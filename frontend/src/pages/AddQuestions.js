import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';

const AddQuestions = () => {
  const { roundId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [questions, setQuestions] = useState([]);
  const [showAddQuestion, setShowAddQuestion] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [roundType, setRoundType] = useState('mcq');
  const [roundData, setRoundData] = useState(null);
  const [questionForm, setQuestionForm] = useState({
    question: '',
    options: ['', '', '', ''],
    correctAnswer: 0,
    testCases: [{ input: '', output: '', description: '' }],
    difficulty: 'medium',
    points: 1
  });
  
  // AI Generation State
  const [generateForm, setGenerateForm] = useState({
    topic: '',
    difficulty: 'medium',
    count: 3
  });
  const [generatedQuestions, setGeneratedQuestions] = useState([]);
  const [selectedGenerated, setSelectedGenerated] = useState(new Set());
  const [generating, setGenerating] = useState(false);
  const [ollamaStatus, setOllamaStatus] = useState(null);
  
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      navigate('/login');
      return;
    }
    
    fetchRoundData();
    fetchQuestions();
    checkOllamaStatus();
  }, [roundId, navigate]);

  const checkOllamaStatus = async () => {
    try {
      const response = await axios.get('/api/ollama-status');
      setOllamaStatus(response.data);
    } catch (error) {
      setOllamaStatus({ status: 'disconnected', ollamaRunning: false });
    }
  };

  const fetchRoundData = async () => {
    try {
      const response = await axios.get(`/api/rounds/${roundId}`);
      setRoundData(response.data);
      setRoundType(response.data.type || 'mcq');
    } catch (error) {
      console.error('Error fetching round data:', error);
      if (error.response?.status === 404) {
        setMessage({ type: 'error', text: 'Round not found' });
      }
    }
  };

  const fetchQuestions = async () => {
    try {
      const response = await axios.get(`/api/questions/${roundId}`);
      setQuestions(response.data);
      
      if (response.data.length > 0 && !roundData) {
        setRoundType(response.data[0].type);
      }
    } catch (error) {
      console.error('Error fetching questions:', error);
      if (error.response?.status === 403) {
        setMessage({ type: 'error', text: 'Access denied. You can only manage your own questions.' });
      }
    } finally {
      setInitialLoading(false);
    }
  };

  const handleGenerateQuestions = async () => {
    if (!generateForm.topic.trim()) {
      setMessage({ type: 'error', text: 'Please enter a topic' });
      return;
    }

    setGenerating(true);
    setMessage('');

    try {
      const response = await axios.post('/api/generate-mcq', {
        topic: generateForm.topic,
        difficulty: generateForm.difficulty,
        count: parseInt(generateForm.count)
      });

      setGeneratedQuestions(response.data.questions);
      setSelectedGenerated(new Set(response.data.questions.map((_, i) => i)));
      setMessage({ type: 'success', text: `Generated ${response.data.questions.length} questions successfully!` });
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Error generating questions:', error);
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.error || 'Failed to generate questions. Make sure Ollama is running.' 
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleAddGeneratedQuestions = async () => {
    const questionsToAdd = Array.from(selectedGenerated).map(index => generatedQuestions[index]);
    
    if (questionsToAdd.length === 0) {
      setMessage({ type: 'error', text: 'Please select at least one question' });
      return;
    }

    setLoading(true);
    let addedCount = 0;
    let failedCount = 0;

    for (const genQuestion of questionsToAdd) {
      try {
        const questionData = {
          roundId,
          type: 'mcq',
          question: genQuestion.question,
          options: genQuestion.options,
          correctAnswer: genQuestion.correctAnswer,
          difficulty: genQuestion.difficulty,
          points: genQuestion.difficulty === 'easy' ? 1 : genQuestion.difficulty === 'medium' ? 2 : 3
        };

        await axios.post('/api/questions', questionData);
        addedCount++;
      } catch (error) {
        console.error('Error adding question:', error);
        failedCount++;
      }
    }

    setLoading(false);
    
    if (addedCount > 0) {
      setMessage({ type: 'success', text: `Added ${addedCount} question${addedCount > 1 ? 's' : ''} successfully!` });
      fetchQuestions();
      setShowGenerateModal(false);
      setGeneratedQuestions([]);
      setSelectedGenerated(new Set());
      setGenerateForm({ topic: '', difficulty: 'medium', count: 3 });
      setTimeout(() => setMessage(''), 3000);
    }
    
    if (failedCount > 0) {
      setMessage({ type: 'error', text: `Failed to add ${failedCount} question${failedCount > 1 ? 's' : ''}` });
    }
  };

  const toggleQuestionSelection = (index) => {
    const newSelected = new Set(selectedGenerated);
    if (newSelected.has(index)) {
      newSelected.delete(index);
    } else {
      newSelected.add(index);
    }
    setSelectedGenerated(newSelected);
  };

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    if (!questionForm.question.trim()) {
      setMessage({ type: 'error', text: 'Question is required' });
      setLoading(false);
      return;
    }

    if (roundType === 'mcq') {
      const filledOptions = questionForm.options.filter(opt => opt.trim());
      if (filledOptions.length < 2) {
        setMessage({ type: 'error', text: 'At least 2 options are required for MCQ questions' });
        setLoading(false);
        return;
      }
      if (!questionForm.options[questionForm.correctAnswer]?.trim()) {
        setMessage({ type: 'error', text: 'Please select a valid correct answer' });
        setLoading(false);
        return;
      }
    }

    if (roundType === 'coding') {
      const validTestCases = questionForm.testCases.filter(tc => tc.input.trim() && tc.output.trim());
      if (validTestCases.length === 0) {
        setMessage({ type: 'error', text: 'At least one test case with input and output is required' });
        setLoading(false);
        return;
      }
    }

    try {
      const questionData = {
        roundId,
        type: roundType,
        question: questionForm.question.trim(),
        difficulty: questionForm.difficulty,
        points: parseInt(questionForm.points) || 1,
        ...(roundType === 'mcq' && {
          options: questionForm.options.filter(opt => opt.trim()),
          correctAnswer: questionForm.correctAnswer
        }),
        ...(roundType === 'coding' && {
          testCases: questionForm.testCases.filter(tc => tc.input.trim() && tc.output.trim())
        })
      };

      await axios.post('/api/questions', questionData);
      setMessage({ type: 'success', text: 'Question added successfully!' });
      
      setQuestionForm({
        question: '',
        options: ['', '', '', ''],
        correctAnswer: 0,
        testCases: [{ input: '', output: '', description: '' }],
        difficulty: 'medium',
        points: 1
      });
      
      setShowAddQuestion(false);
      fetchQuestions();
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      console.error('Error adding question:', error);
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.error || 'Failed to add question' 
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteQuestion = async (questionId) => {
    if (!window.confirm('Are you sure you want to delete this question?')) {
      return;
    }

    try {
      await axios.delete(`/api/questions/${questionId}`);
      setMessage({ type: 'success', text: 'Question deleted successfully!' });
      fetchQuestions();
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      setMessage({ 
        type: 'error', 
        text: error.response?.data?.error || 'Failed to delete question' 
      });
    }
  };

  const updateOption = (index, value) => {
    const newOptions = [...questionForm.options];
    newOptions[index] = value;
    setQuestionForm({ ...questionForm, options: newOptions });
  };

  const addTestCase = () => {
    setQuestionForm({
      ...questionForm,
      testCases: [...questionForm.testCases, { input: '', output: '', description: '' }]
    });
  };

  const updateTestCase = (index, field, value) => {
    const newTestCases = [...questionForm.testCases];
    newTestCases[index][field] = value;
    setQuestionForm({ ...questionForm, testCases: newTestCases });
  };

  const removeTestCase = (index) => {
    if (questionForm.testCases.length > 1) {
      const newTestCases = questionForm.testCases.filter((_, i) => i !== index);
      setQuestionForm({ ...questionForm, testCases: newTestCases });
    }
  };

  if (initialLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading questions...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Manage Questions</h1>
              <p className="text-gray-600">
                {roundData ? `${roundData.roundName} - ${roundData.type?.toUpperCase()} Round` : `Round ID: ${roundId}`}
              </p>
            </div>
            <div className="flex space-x-3">
              {roundType === 'mcq' && ollamaStatus?.mcqModelAvailable && (
                <button
                  onClick={() => setShowGenerateModal(true)}
                  className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors flex items-center space-x-2"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                  <span>Generate with AI</span>
                </button>
              )}
              <button
                onClick={() => setShowAddQuestion(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Add Manually
              </button>
              <button
                onClick={() => navigate('/company')}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {message && (
          <div className={`mb-6 p-4 rounded-lg ${
            message.type === 'success' 
              ? 'bg-green-50 border border-green-200 text-green-700'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}>
            {message.text}
          </div>
        )}

        {roundData && (
          <div className="bg-white p-4 rounded-lg border mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium text-gray-900">Round Information</h3>
                <p className="text-sm text-gray-600">
                  Type: {roundData.type?.toUpperCase()} | Duration: {roundData.duration || 'N/A'} minutes
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-sm ${
                roundData.type === 'mcq' 
                  ? 'bg-blue-100 text-blue-800' 
                  : 'bg-green-100 text-green-800'
              }`}>
                {roundData.type?.toUpperCase() || 'UNKNOWN'}
              </span>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border">
          <div className="p-6 border-b">
            <h3 className="text-lg font-semibold text-gray-900">Questions ({questions.length})</h3>
          </div>
          
          <div className="p-6">
            {questions.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <svg className="w-12 h-12 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-lg mb-2">No questions added yet</p>
                <p className="text-sm text-gray-400 mb-4">Add questions manually or generate with AI.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {questions.map((question, index) => (
                  <div key={question.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-2">
                          <h4 className="font-medium text-gray-900">Question {index + 1}</h4>
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            question.type === 'mcq' 
                              ? 'bg-blue-100 text-blue-800' 
                              : 'bg-green-100 text-green-800'
                          }`}>
                            {question.type?.toUpperCase()}
                          </span>
                          {question.difficulty && (
                            <span className={`px-2 py-1 rounded-full text-xs ${
                              question.difficulty === 'easy' ? 'bg-green-100 text-green-800' :
                              question.difficulty === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                              'bg-red-100 text-red-800'
                            }`}>
                              {question.difficulty}
                            </span>
                          )}
                          {question.points && (
                            <span className="text-sm text-gray-500">
                              {question.points} point{question.points !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteQuestion(question.id)}
                        className="px-3 py-1 text-sm bg-red-100 text-red-700 hover:bg-red-200 rounded-lg transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                    
                    <p className="text-gray-700 mb-3 whitespace-pre-wrap">{question.question}</p>
                    
                    {question.type === 'mcq' && question.options && (
                      <div className="space-y-2">
                        {question.options.map((option, optIndex) => (
                          <div key={optIndex} className={`p-2 rounded ${
                            optIndex === question.correctAnswer 
                              ? 'bg-green-50 border border-green-200' 
                              : 'bg-gray-50'
                          }`}>
                            {String.fromCharCode(65 + optIndex)}. {option}
                            {optIndex === question.correctAnswer && (
                              <span className="ml-2 text-green-600 text-sm font-medium">(Correct Answer)</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    
                    {question.type === 'coding' && question.testCases && (
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-gray-700">Test Cases ({question.testCases.length}):</p>
                        <div className="grid gap-3">
                          {question.testCases.map((testCase, tcIndex) => (
                            <div key={tcIndex} className="bg-gray-50 p-3 rounded text-sm">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                <div>
                                  <p className="font-medium text-gray-700">Input:</p>
                                  <p className="font-mono text-gray-600 bg-white p-1 rounded">{testCase.input}</p>
                                </div>
                                <div>
                                  <p className="font-medium text-gray-700">Expected Output:</p>
                                  <p className="font-mono text-gray-600 bg-white p-1 rounded">{testCase.output}</p>
                                </div>
                              </div>
                              {testCase.description && (
                                <div className="mt-2">
                                  <p className="font-medium text-gray-700">Description:</p>
                                  <p className="text-gray-600">{testCase.description}</p>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* AI Generation Modal */}
      {showGenerateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-xl font-semibold text-gray-900">Generate MCQ Questions with AI</h3>
                  <p className="text-sm text-gray-500 mt-1">Powered by Ollama</p>
                </div>
                <button
                  onClick={() => {
                    setShowGenerateModal(false);
                    setGeneratedQuestions([]);
                    setSelectedGenerated(new Set());
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {generatedQuestions.length === 0 ? (
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Topic *
                    </label>
                    <input
                      type="text"
                      value={generateForm.topic}
                      onChange={(e) => setGenerateForm({...generateForm, topic: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      placeholder="e.g., JavaScript Arrays, Python Loops, Data Structures"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Difficulty Level
                      </label>
                      <select
                        value={generateForm.difficulty}
                        onChange={(e) => setGenerateForm({...generateForm, difficulty: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="very-easy">Very Easy</option>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                        <option value="very-hard">Very Hard</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Number of Questions
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={generateForm.count}
                        onChange={(e) => setGenerateForm({...generateForm, count: e.target.value})}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleGenerateQuestions}
                    disabled={generating || !generateForm.topic.trim()}
                    className="w-full px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
                  >
                    {generating ? (
                      <>
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                        <span>Generating Questions...</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                        <span>Generate Questions</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-medium text-gray-900">Generated Questions</h4>
                      <p className="text-sm text-gray-500">
                        {selectedGenerated.size} of {generatedQuestions.length} selected
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setGeneratedQuestions([]);
                        setSelectedGenerated(new Set());
                      }}
                      className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                      Regenerate
                    </button>
                  </div>

                  <div className="space-y-4 max-h-96 overflow-y-auto">
                    {generatedQuestions.map((genQ, index) => (
                      <div 
                        key={index} 
                        className={`border rounded-lg p-4 transition-all ${
                          selectedGenerated.has(index) 
                            ? 'border-purple-300 bg-purple-50' 
                            : 'border-gray-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start space-x-3">
                          <input
                            type="checkbox"
                            checked={selectedGenerated.has(index)}
                            onChange={() => toggleQuestionSelection(index)}
                            className="mt-1 h-4 w-4 text-purple-600 rounded focus:ring-purple-500"
                          />
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-2">
                              <span className="font-medium text-gray-900">Question {index + 1}</span>
                              <span className={`px-2 py-0.5 rounded-full text-xs ${
                                genQ.difficulty === 'easy' || genQ.difficulty === 'very-easy' 
                                  ? 'bg-green-100 text-green-800' :
                                genQ.difficulty === 'medium' 
                                  ? 'bg-yellow-100 text-yellow-800' :
                                'bg-red-100 text-red-800'
                              }`}>
                                {genQ.difficulty}
                              </span>
                            </div>
                            <p className="text-gray-700 mb-3">{genQ.question}</p>
                            <div className="space-y-1.5">
                              {genQ.options.map((option, optIndex) => (
                                <div 
                                  key={optIndex} 
                                  className={`p-2 rounded text-sm ${
                                    optIndex === genQ.correctAnswer 
                                      ? 'bg-green-100 border border-green-300 text-green-900' 
                                      : 'bg-gray-50 text-gray-700'
                                  }`}
                                >
                                  {String.fromCharCode(65 + optIndex)}. {option}
                                  {optIndex === genQ.correctAnswer && (
                                    <span className="ml-2 text-green-700 text-xs font-medium">✓ Correct</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex space-x-3 pt-4 border-t">
                    <button
                      onClick={() => {
                        setGeneratedQuestions([]);
                        setSelectedGenerated(new Set());
                      }}
                      className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddGeneratedQuestions}
                      disabled={loading || selectedGenerated.size === 0}
                      className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors"
                    >
                      {loading ? 'Adding...' : `Add Selected (${selectedGenerated.size})`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Question Modal */}
      {showAddQuestion && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-semibold text-gray-900">
                  Add {roundType === 'mcq' ? 'MCQ' : 'Coding'} Question
                </h3>
                <button
                  onClick={() => setShowAddQuestion(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleAddQuestion} className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Question *
                  </label>
                  <textarea
                    rows={4}
                    value={questionForm.question}
                    onChange={(e) => setQuestionForm({...questionForm, question: e.target.value})}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={roundType === 'mcq' ? 'Enter your question...' : 'Describe the coding problem...'}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Difficulty
                    </label>
                    <select
                      value={questionForm.difficulty}
                      onChange={(e) => setQuestionForm({...questionForm, difficulty: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Points
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={questionForm.points}
                      onChange={(e) => setQuestionForm({...questionForm, points: e.target.value})}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {roundType === 'mcq' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Options *
                      </label>
                      <div className="space-y-3">
                        {questionForm.options.map((option, index) => (
                          <div key={index} className="flex items-center space-x-3">
                            <input
                              type="radio"
                              name="correctAnswer"
                              checked={questionForm.correctAnswer === index}
                              onChange={() => setQuestionForm({...questionForm, correctAnswer: index})}
                              className="h-4 w-4 text-blue-600"
                            />
                            <span className="text-sm font-medium text-gray-700 w-4">
                              {String.fromCharCode(65 + index)}.
                            </span>
                            <input
                              type="text"
                              value={option}
                              onChange={(e) => updateOption(index, e.target.value)}
                              required
                              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                              placeholder={`Option ${String.fromCharCode(65 + index)}`}
                            />
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-gray-500 mt-2">Select the radio button next to the correct answer</p>
                    </div>
                  </>
                )}

                {roundType === 'coding' && (
                  <div>
                    <div className="flex justify-between items-center mb-3">
                      <label className="block text-sm font-medium text-gray-700">
                        Test Cases *
                      </label>
                      <button
                        type="button"
                        onClick={addTestCase}
                        className="px-3 py-1 text-sm bg-blue-100 text-blue-700 hover:bg-blue-200 rounded transition-colors"
                      >
                        Add Test Case
                      </button>
                    </div>
                    
                    <div className="space-y-4">
                      {questionForm.testCases.map((testCase, index) => (
                        <div key={index} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex justify-between items-center mb-3">
                            <h4 className="text-sm font-medium text-gray-700">Test Case {index + 1}</h4>
                            {questionForm.testCases.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeTestCase(index)}
                                className="text-red-600 hover:text-red-800 text-sm"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">Input *</label>
                              <textarea
                                rows={2}
                                value={testCase.input}
                                onChange={(e) => updateTestCase(index, 'input', e.target.value)}
                                required
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                                placeholder="Input data"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-gray-600 mb-1">Expected Output *</label>
                              <textarea
                                rows={2}
                                value={testCase.output}
                                onChange={(e) => updateTestCase(index, 'output', e.target.value)}
                                required
                                className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                                placeholder="Expected output"
                              />
                            </div>
                          </div>
                          <div className="mt-3">
                            <label className="block text-xs font-medium text-gray-600 mb-1">Description (Optional)</label>
                            <input
                              type="text"
                              value={testCase.description}
                              onChange={(e) => updateTestCase(index, 'description', e.target.value)}
                              className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                              placeholder="Brief description of this test case"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddQuestion(false);
                      setQuestionForm({
                        question: '',
                        options: ['', '', '', ''],
                        correctAnswer: 0,
                        testCases: [{ input: '', output: '', description: '' }],
                        difficulty: 'medium',
                        points: 1
                      });
                    }}
                    className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    {loading ? 'Adding...' : 'Add Question'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AddQuestions;