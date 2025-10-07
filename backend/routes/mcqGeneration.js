const express = require('express');
const router = express.Router();
const axios = require('axios');

// Ollama API endpoint (adjust if your Ollama instance is running elsewhere)
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

/**
 * Generate MCQ questions using Ollama
 * POST /api/generate-mcq
 * Body: { topic, difficulty, count }
 */
router.post('/generate-mcq', async (req, res) => {
  try {
    const { topic, difficulty = 'medium', count = 1 } = req.body;

    // Validation
    if (!topic || !topic.trim()) {
      return res.status(400).json({ error: 'Topic is required' });
    }

    if (count < 1 || count > 10) {
      return res.status(400).json({ error: 'Count must be between 1 and 10' });
    }

    const validDifficulties = ['very-easy', 'easy', 'medium', 'hard', 'very-hard'];
    if (!validDifficulties.includes(difficulty.toLowerCase())) {
      return res.status(400).json({ error: 'Invalid difficulty level' });
    }

    // Create prompt for Ollama
    const prompt = `Generate ${count} multiple-choice question${count > 1 ? 's' : ''} about "${topic}" with ${difficulty} difficulty level.`;

    // Call Ollama API
    const ollamaResponse = await axios.post(`${OLLAMA_URL}/api/generate`, {
      model: 'mcq',
      prompt: prompt,
      stream: false
    }, {
      timeout: 60000 // 60 second timeout
    });

    const generatedText = ollamaResponse.data.response;

    // Parse the generated text into structured MCQ format
    const questions = parseMCQResponse(generatedText, difficulty);

    if (questions.length === 0) {
      return res.status(500).json({ 
        error: 'Failed to parse generated questions',
        rawResponse: generatedText 
      });
    }

    res.json({
      success: true,
      questions: questions,
      topic: topic,
      difficulty: difficulty,
      count: questions.length
    });

  } catch (error) {
    console.error('Error generating MCQ:', error);
    
    if (error.code === 'ECONNREFUSED') {
      return res.status(503).json({ 
        error: 'Ollama service is not running. Please start Ollama.' 
      });
    }

    res.status(500).json({ 
      error: 'Failed to generate questions',
      details: error.message 
    });
  }
});

/**
 * Parse Ollama response into structured MCQ format
 */
function parseMCQResponse(text, difficulty) {
  const questions = [];
  
  // Split by question numbers (1., 2., etc.)
  const questionBlocks = text.split(/\d+\.\s*Question:/i).filter(block => block.trim());

  questionBlocks.forEach(block => {
    try {
      // Extract question text
      const questionMatch = block.match(/^(.+?)(?=Options:|A\))/s);
      if (!questionMatch) return;
      
      const questionText = questionMatch[1].trim();

      // Extract options
      const optionMatches = block.matchAll(/([A-D])\)\s*(.+?)(?=[A-D]\)|Answer:|$)/gs);
      const options = [];
      
      for (const match of optionMatches) {
        options.push(match[2].trim());
      }

      // Extract correct answer
      const answerMatch = block.match(/Answer:\s*([A-D])/i);
      if (!answerMatch || options.length !== 4) return;

      const correctAnswerLetter = answerMatch[1].toUpperCase();
      const correctAnswerIndex = correctAnswerLetter.charCodeAt(0) - 65; // A=0, B=1, C=2, D=3

      if (questionText && options.length === 4 && correctAnswerIndex >= 0 && correctAnswerIndex < 4) {
        questions.push({
          question: questionText,
          options: options,
          correctAnswer: correctAnswerIndex,
          difficulty: difficulty
        });
      }
    } catch (err) {
      console.error('Error parsing question block:', err);
    }
  });

  return questions;
}

/**
 * Health check endpoint for Ollama service
 * GET /api/ollama-status
 */
router.get('/ollama-status', async (req, res) => {
  try {
    const response = await axios.get(`${OLLAMA_URL}/api/tags`, {
      timeout: 5000
    });
    
    const models = response.data.models || [];
    const hasMcqModel = models.some(model => model.name.includes('mcq'));

    res.json({
      status: 'connected',
      ollamaRunning: true,
      mcqModelAvailable: hasMcqModel,
      models: models.map(m => m.name)
    });
  } catch (error) {
    res.status(503).json({
      status: 'disconnected',
      ollamaRunning: false,
      mcqModelAvailable: false,
      error: error.message
    });
  }
});

module.exports = router;