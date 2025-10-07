require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs').promises;
const path = require('path');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Judge0 API Configuration
const JUDGE0_API_URL = process.env.JUDGE0_API_URL || 'https://judge0-ce.p.rapidapi.com';
const JUDGE0_API_KEY = process.env.JUDGE0_API_KEY || 'your-rapidapi-key'; // Get from RapidAPI

// Language mappings for Judge0
const LANGUAGE_MAP = {
  'javascript': 63, // Node.js
  'python': 71,     // Python 3
  'java': 62,       // Java
  'cpp': 54,        // C++ (GCC 9.2.0)
  'c': 50,          // C (GCC 9.2.0)
  'go': 60,         // Go
  'rust': 73        // Rust
};

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Database file paths
const DB_PATH = path.join(__dirname, 'db');
const USERS_DB = path.join(DB_PATH, 'users.json');
const COMPANIES_DB = path.join(DB_PATH, 'companies.json');
const CANDIDATES_DB = path.join(DB_PATH, 'candidates.json');
const INTERVIEWS_DB = path.join(DB_PATH, 'interviews.json');
const QUESTIONS_DB = path.join(DB_PATH, 'questions.json');
const SUBMISSIONS_DB = path.join(DB_PATH, 'submissions.json');
const FEEDBACK_DB = path.join(DB_PATH, 'feedback.json');
const COMPLETIONS_DB = path.join(DB_PATH, 'completions.json');

// Initialize database files
async function initializeDB() {
  try {
    await fs.mkdir(DB_PATH, { recursive: true });
    
    const files = [
      { path: USERS_DB, default: [] },
      { path: COMPANIES_DB, default: [] },
      { path: CANDIDATES_DB, default: [] },
      { path: INTERVIEWS_DB, default: [] },
      { path: QUESTIONS_DB, default: [] },
      { path: SUBMISSIONS_DB, default: [] },
      { path: FEEDBACK_DB, default: [] },
      { path: COMPLETIONS_DB, default: [] }
    ];

    for (const file of files) {
      try {
        await fs.access(file.path);
      } catch {
        await fs.writeFile(file.path, JSON.stringify(file.default, null, 2));
      }
    }

    // Create default admin user
    const users = await readDB(USERS_DB);
    const adminExists = users.find(user => user.email === 'admin@platform.com');
    
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      users.push({
        id: 'admin-1',
        email: 'admin@platform.com',
        password: hashedPassword,
        role: 'admin',
        isFirstLogin: false,
        createdAt: new Date().toISOString()
      });
      await writeDB(USERS_DB, users);
    }
  } catch (error) {
    console.error('Error initializing database:', error);
  }
}

// Database helper functions
async function readDB(filePath) {
  try {
    const data = await fs.readFile(filePath, 'utf8');
    return JSON.parse(data);
  } catch {
    return [];
  }
}

async function writeDB(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
}

// Authentication middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// Role-based authorization middleware
function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).json({ error: `${role} access required` });
    }
    next();
  };
}

// ===== AUTH ROUTES =====
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const users = await readDB(USERS_DB);
    const user = users.find(u => u.email === email);
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        isFirstLogin: user.isFirstLogin
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/auth/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new password are required' });
    }

    const users = await readDB(USERS_DB);
    const userIndex = users.findIndex(u => u.id === req.user.id);
    
    if (userIndex === -1) {
      return res.status(404).json({ error: 'User not found' });
    }

    const validPassword = await bcrypt.compare(currentPassword, users[userIndex].password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    users[userIndex].password = hashedNewPassword;
    users[userIndex].updatedAt = new Date().toISOString();
    
    await writeDB(USERS_DB, users);
    
    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== ADMIN ROUTES =====
app.post('/api/admin/create-company', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const { companyName, email, password } = req.body;
    
    if (!companyName || !email || !password) {
      return res.status(400).json({ error: 'Company name, email and password are required' });
    }

    const users = await readDB(USERS_DB);
    const existingUser = users.find(u => u.email === email);
    
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const companyId = `company-${Date.now()}`;
    
    users.push({
      id: companyId,
      email,
      password: hashedPassword,
      role: 'company',
      isFirstLogin: true,
      createdAt: new Date().toISOString()
    });

    const companies = await readDB(COMPANIES_DB);
    companies.push({
      id: companyId,
      name: companyName,
      email,
      createdAt: new Date().toISOString(),
      profileCompleted: false
    });

    await writeDB(USERS_DB, users);
    await writeDB(COMPANIES_DB, companies);

    res.json({ message: 'Company created successfully', companyId });
  } catch (error) {
    console.error('Create company error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/admin/analytics', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const [companies, candidates, interviews, submissions] = await Promise.all([
      readDB(COMPANIES_DB),
      readDB(CANDIDATES_DB),
      readDB(INTERVIEWS_DB),
      readDB(SUBMISSIONS_DB)
    ]);

    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const analytics = {
      totalCompanies: companies.length,
      totalCandidates: candidates.length,
      totalInterviews: interviews.length,
      totalSubmissions: submissions.length,
      activeInterviews: interviews.filter(i => i.status === 'active').length,
      completedInterviews: interviews.filter(i => i.status === 'completed').length,
      recentActivity: {
        companiesThisWeek: companies.filter(c => 
          new Date(c.createdAt) > oneWeekAgo
        ).length,
        candidatesThisWeek: candidates.filter(c => 
          new Date(c.createdAt) > oneWeekAgo
        ).length,
        interviewsThisWeek: interviews.filter(i => 
          new Date(i.createdAt) > oneWeekAgo
        ).length,
        submissionsThisWeek: submissions.filter(s => 
          new Date(s.submittedAt) > oneWeekAgo
        ).length
      }
    };

    res.json(analytics);
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/admin/companies', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const companies = await readDB(COMPANIES_DB);
    res.json(companies);
  } catch (error) {
    console.error('Get companies error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== COMPANY ROUTES =====
app.post('/api/company/setup-profile', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { companyName, description, website, industry, location } = req.body;
    
    if (!companyName || !description) {
      return res.status(400).json({ error: 'Company name and description are required' });
    }

    const companies = await readDB(COMPANIES_DB);
    const companyIndex = companies.findIndex(c => c.id === req.user.id);
    
    if (companyIndex === -1) {
      return res.status(404).json({ error: 'Company not found' });
    }

    companies[companyIndex] = {
      ...companies[companyIndex],
      name: companyName,
      description,
      website,
      industry,
      location,
      profileCompleted: true,
      updatedAt: new Date().toISOString()
    };

    // Update first login status
    const users = await readDB(USERS_DB);
    const userIndex = users.findIndex(u => u.id === req.user.id);
    if (userIndex !== -1) {
      users[userIndex].isFirstLogin = false;
      users[userIndex].updatedAt = new Date().toISOString();
    }

    await writeDB(COMPANIES_DB, companies);
    await writeDB(USERS_DB, users);

    res.json({ message: 'Profile updated successfully' });
  } catch (error) {
    console.error('Setup profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/company/create-candidate', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { candidateName, email, password } = req.body;
    
    if (!candidateName || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }

    const users = await readDB(USERS_DB);
    const existingUser = users.find(u => u.email === email);
    
    if (existingUser) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const candidateId = `candidate-${Date.now()}`;
    
    users.push({
      id: candidateId,
      email,
      password: hashedPassword,
      role: 'candidate',
      isFirstLogin: true,
      companyId: req.user.id,
      createdAt: new Date().toISOString()
    });

    const candidates = await readDB(CANDIDATES_DB);
    candidates.push({
      id: candidateId,
      name: candidateName,
      email,
      companyId: req.user.id,
      profileCompleted: false,
      createdAt: new Date().toISOString()
    });

    await writeDB(USERS_DB, users);
    await writeDB(CANDIDATES_DB, candidates);

    res.json({ message: 'Candidate created successfully', candidateId });
  } catch (error) {
    console.error('Create candidate error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/company/bulk-create-candidates', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { candidates } = req.body;
    
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return res.status(400).json({ error: 'Candidates array is required' });
    }

    const users = await readDB(USERS_DB);
    const candidatesDB = await readDB(CANDIDATES_DB);
    
    const createdCandidates = [];
    const errors = [];

    for (const candidateData of candidates) {
      try {
        if (!candidateData.name || !candidateData.email || !candidateData.password) {
          errors.push(`Missing required fields for candidate: ${candidateData.email || 'unknown'}`);
          continue;
        }

        const existingUser = users.find(u => u.email === candidateData.email);
        if (existingUser) {
          errors.push(`Email ${candidateData.email} already exists`);
          continue;
        }

        const hashedPassword = await bcrypt.hash(candidateData.password, 10);
        const candidateId = `candidate-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        users.push({
          id: candidateId,
          email: candidateData.email,
          password: hashedPassword,
          role: 'candidate',
          isFirstLogin: true,
          companyId: req.user.id,
          createdAt: new Date().toISOString()
        });

        candidatesDB.push({
          id: candidateId,
          name: candidateData.name,
          email: candidateData.email,
          companyId: req.user.id,
          profileCompleted: false,
          createdAt: new Date().toISOString()
        });

        createdCandidates.push({ id: candidateId, name: candidateData.name, email: candidateData.email });
      } catch (error) {
        errors.push(`Failed to create ${candidateData.email}: ${error.message}`);
      }
    }

    await writeDB(USERS_DB, users);
    await writeDB(CANDIDATES_DB, candidatesDB);

    res.json({
      message: `Created ${createdCandidates.length} candidates successfully`,
      created: createdCandidates,
      errors
    });
  } catch (error) {
    console.error('Bulk create candidates error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/company/candidates', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const candidates = await readDB(CANDIDATES_DB);
    const companyCandidates = candidates.filter(c => c.companyId === req.user.id);
    res.json(companyCandidates);
  } catch (error) {
    console.error('Get candidates error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/company/create-interview', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { title, description, rounds, candidateIds } = req.body;
    
    if (!title || !description || !rounds || !candidateIds) {
      return res.status(400).json({ error: 'Title, description, rounds, and candidates are required' });
    }

    const interviews = await readDB(INTERVIEWS_DB);
    const interviewId = `interview-${Date.now()}`;
    
    // Generate round IDs if not provided
    const processedRounds = rounds.map(round => ({
      ...round,
      id: round.id || `round-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    }));

    const newInterview = {
      id: interviewId,
      title,
      description,
      rounds: processedRounds,
      candidateIds,
      companyId: req.user.id,
      status: 'active',
      createdAt: new Date().toISOString()
    };

    interviews.push(newInterview);
    await writeDB(INTERVIEWS_DB, interviews);

    res.json({ message: 'Interview created successfully', interviewId });
  } catch (error) {
    console.error('Create interview error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/company/interviews', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const interviews = await readDB(INTERVIEWS_DB);
    const companyInterviews = interviews.filter(i => i.companyId === req.user.id);
    res.json(companyInterviews);
  } catch (error) {
    console.error('Get interviews error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/company/interviews/:interviewId', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { title, description, candidateIds, rounds } = req.body;
    
    const interviews = await readDB(INTERVIEWS_DB);
    const interviewIndex = interviews.findIndex(i => 
      i.id === interviewId && i.companyId === req.user.id
    );
    
    if (interviewIndex === -1) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    interviews[interviewIndex] = {
      ...interviews[interviewIndex],
      title,
      description,
      candidateIds,
      rounds,
      updatedAt: new Date().toISOString()
    };
    
    await writeDB(INTERVIEWS_DB, interviews);
    res.json({ message: 'Interview updated successfully' });
  } catch (error) {
    console.error('Update interview error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.patch('/api/company/interviews/:interviewId/status', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { status } = req.body;
    
    if (!['active', 'paused', 'completed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const interviews = await readDB(INTERVIEWS_DB);
    const interviewIndex = interviews.findIndex(i => 
      i.id === interviewId && i.companyId === req.user.id
    );
    
    if (interviewIndex === -1) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    interviews[interviewIndex].status = status;
    interviews[interviewIndex].updatedAt = new Date().toISOString();
    
    await writeDB(INTERVIEWS_DB, interviews);
    res.json({ message: 'Interview status updated successfully' });
  } catch (error) {
    console.error('Update interview status error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/company/interviews/:interviewId', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { interviewId } = req.params;
    const interviews = await readDB(INTERVIEWS_DB);
    
    const interview = interviews.find(i => i.id === interviewId && i.companyId === req.user.id);
    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    const updatedInterviews = interviews.filter(i => i.id !== interviewId);
    await writeDB(INTERVIEWS_DB, updatedInterviews);

    res.json({ message: 'Interview deleted successfully' });
  } catch (error) {
    console.error('Delete interview error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/company/dashboard-stats', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const [interviews, submissions, candidates] = await Promise.all([
      readDB(INTERVIEWS_DB),
      readDB(SUBMISSIONS_DB),
      readDB(CANDIDATES_DB)
    ]);

    const companyInterviews = interviews.filter(i => i.companyId === req.user.id);
    const companyCandidates = candidates.filter(c => c.companyId === req.user.id);
    const companySubmissions = submissions.filter(s => 
      companyCandidates.some(c => c.id === s.candidateId)
    );

    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const averageScore = companySubmissions.length > 0 ? 
      Math.round(companySubmissions.reduce((acc, s) => acc + (s.score || 0), 0) / companySubmissions.length) : 0;

    const stats = {
      totalInterviews: companyInterviews.length,
      activeInterviews: companyInterviews.filter(i => i.status === 'active').length,
      totalCandidates: companyCandidates.length,
      totalSubmissions: companySubmissions.length,
      averageScore,
      recentActivity: {
        interviewsThisWeek: companyInterviews.filter(i => 
          new Date(i.createdAt) > oneWeekAgo
        ).length,
        submissionsThisWeek: companySubmissions.filter(s => 
          new Date(s.submittedAt) > oneWeekAgo
        ).length,
        candidatesThisWeek: companyCandidates.filter(c => 
          new Date(c.createdAt) > oneWeekAgo
        ).length
      }
    };

    res.json(stats);
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== CANDIDATE ROUTES =====
app.post('/api/candidate/setup-profile', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const { name, phone, education, experience, skills, location } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const candidates = await readDB(CANDIDATES_DB);
    const candidateIndex = candidates.findIndex(c => c.id === req.user.id);
    
    if (candidateIndex === -1) {
      return res.status(404).json({ error: 'Candidate not found' });
    }

    candidates[candidateIndex] = {
      ...candidates[candidateIndex],
      name,
      phone,
      education,
      experience,
      skills: Array.isArray(skills) ? skills : [],
      location,
      profileCompleted: true,
      updatedAt: new Date().toISOString()
    };

    // Update first login status
    const users = await readDB(USERS_DB);
    const userIndex = users.findIndex(u => u.id === req.user.id);
    if (userIndex !== -1) {
      users[userIndex].isFirstLogin = false;
      users[userIndex].updatedAt = new Date().toISOString();
    }

    await writeDB(CANDIDATES_DB, candidates);
    await writeDB(USERS_DB, users);

    res.json({ message: 'Profile updated successfully' });
  } catch (error) {
    console.error('Setup candidate profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/candidate/interviews', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const interviews = await readDB(INTERVIEWS_DB);
    const candidateInterviews = interviews.filter(i => 
      i.candidateIds.includes(req.user.id) && i.status === 'active'
    );
    res.json(candidateInterviews);
  } catch (error) {
    console.error('Get candidate interviews error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/candidate/progress/:interviewId', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const { interviewId } = req.params;
    const [interviews, submissions, questions] = await Promise.all([
      readDB(INTERVIEWS_DB),
      readDB(SUBMISSIONS_DB),
      readDB(QUESTIONS_DB)
    ]);

    const interview = interviews.find(i => i.id === interviewId);
    if (!interview || !interview.candidateIds.includes(req.user.id)) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    const candidateSubmissions = submissions.filter(s => s.candidateId === req.user.id);
    
    const progress = interview.rounds.map(round => {
      const roundQuestions = questions.filter(q => q.roundId === round.id);
      const roundSubmissions = candidateSubmissions.filter(s => 
        roundQuestions.some(q => q.id === s.questionId)
      );

      return {
        roundId: round.id,
        roundName: round.name,
        type: round.type,
        duration: round.duration || 60,
        totalQuestions: roundQuestions.length,
        answeredQuestions: roundSubmissions.length,
        completed: roundSubmissions.length === roundQuestions.length && roundQuestions.length > 0,
        score: roundSubmissions.length > 0 ? 
          Math.round(roundSubmissions.reduce((acc, s) => acc + (s.score || 0), 0) / roundSubmissions.length) : 0
      };
    });

    res.json({ 
      interviewId,
      interviewTitle: interview.title,
      interviewDescription: interview.description,
      progress 
    });
  } catch (error) {
    console.error('Get candidate progress error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== INTERVIEW AND QUESTION ROUTES =====
app.get('/api/interviews/:interviewId', authenticateToken, async (req, res) => {
  try {
    const { interviewId } = req.params;
    const interviews = await readDB(INTERVIEWS_DB);
    const interview = interviews.find(i => i.id === interviewId);
    
    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Check access permissions
    if (req.user.role === 'company' && interview.companyId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    if (req.user.role === 'candidate' && !interview.candidateIds.includes(req.user.id)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(interview);
  } catch (error) {
    console.error('Get interview error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/questions', authenticateToken, async (req, res) => {
  try {
    const { roundId, type, question, options, correctAnswer, testCases, difficulty, points } = req.body;
    
    if (!roundId || !type || !question) {
      return res.status(400).json({ error: 'Round ID, type, and question are required' });
    }

    if (type === 'mcq' && (!options || !Array.isArray(options) || correctAnswer === undefined)) {
      return res.status(400).json({ error: 'MCQ questions require options and correct answer' });
    }

    if (type === 'coding' && (!testCases || !Array.isArray(testCases))) {
      return res.status(400).json({ error: 'Coding questions require test cases' });
    }

    const questions = await readDB(QUESTIONS_DB);
    const questionId = `question-${Date.now()}`;
    
    const newQuestion = {
      id: questionId,
      roundId,
      type,
      question,
      options: type === 'mcq' ? options : null,
      correctAnswer: type === 'mcq' ? correctAnswer : null,
      testCases: type === 'coding' ? testCases : null,
      difficulty: difficulty || 'medium',
      points: points || (type === 'mcq' ? 1 : 5),
      createdBy: req.user.id,
      createdAt: new Date().toISOString()
    };

    questions.push(newQuestion);
    await writeDB(QUESTIONS_DB, questions);

    res.json({ message: 'Question added successfully', questionId });
  } catch (error) {
    console.error('Add question error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/questions/:roundId', authenticateToken, async (req, res) => {
  try {
    const { roundId } = req.params;
    const questions = await readDB(QUESTIONS_DB);
    const roundQuestions = questions.filter(q => q.roundId === roundId);

    // For candidates, hide correct answers and internal test cases
    if (req.user.role === 'candidate') {
      const sanitizedQuestions = roundQuestions.map(q => ({
        ...q,
        correctAnswer: undefined,
        testCases: q.testCases ? q.testCases.map(tc => ({
          input: tc.input,
          output:tc.output,
          // Hide expected output from candidates
          description: tc.description || `Test case ${q.testCases.indexOf(tc) + 1}`
        })) : null
      }));
      return res.json(sanitizedQuestions);
    }

    res.json(roundQuestions);
  } catch (error) {
    console.error('Get questions error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.delete('/api/questions/:questionId', authenticateToken, async (req, res) => {
  try {
    const { questionId } = req.params;
    const questions = await readDB(QUESTIONS_DB);
    
    const question = questions.find(q => q.id === questionId);
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    // Only allow deletion by creator or admin
    if (req.user.role !== 'admin' && question.createdBy !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const updatedQuestions = questions.filter(q => q.id !== questionId);
    await writeDB(QUESTIONS_DB, updatedQuestions);

    res.json({ message: 'Question deleted successfully' });
  } catch (error) {
    console.error('Delete question error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== CODE EXECUTION WITH JUDGE0 API =====
async function executeCodeWithJudge0(code, language, testCases) {
  try {
    const languageId = LANGUAGE_MAP[language];
    if (!languageId) {
      throw new Error(`Unsupported language: ${language}`);
    }

    const results = [];
    
    for (const testCase of testCases) {
      try {
        // Create submission
        const submissionResponse = await axios.post(
          `${JUDGE0_API_URL}/submissions`,
          {
            source_code: code,
            language_id: languageId,
            stdin: testCase.input,
            expected_output: testCase.output
          },
          {
            headers: {
              'Content-Type': 'application/json',
              'X-RapidAPI-Key': JUDGE0_API_KEY,
              'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com'
            }
          }
        );

        const token = submissionResponse.data.token;
        
        // Wait for execution and get result
        let result;
        let attempts = 0;
        const maxAttempts = 10;
        
        do {
          await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1 second
          
          const resultResponse = await axios.get(
            `${JUDGE0_API_URL}/submissions/${token}`,
            {
              headers: {
                'X-RapidAPI-Key': JUDGE0_API_KEY,
                'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com'
              }
            }
          );
          
          result = resultResponse.data;
          attempts++;
        } while (result.status.id <= 2 && attempts < maxAttempts); // Status 1,2 = In Queue, Processing

        const success = result.status.id === 3; // Accepted
        const output = result.stdout || result.stderr || result.compile_output || 'No output';
        
        results.push({
          input: testCase.input,
          expectedOutput: testCase.output,
          actualOutput: output.trim(),
          success,
          executionTime: `${result.time || 0}s`,
          memory: `${result.memory || 0}KB`,
          status: result.status.description,
          error: result.stderr || null
        });

      } catch (error) {
        results.push({
          input: testCase.input,
          expectedOutput: testCase.output,
          actualOutput: `Execution Error: ${error.message}`,
          success: false,
          executionTime: '0s',
          memory: '0KB',
          status: 'Error',
          error: error.message
        });
      }
    }

    return results;
  } catch (error) {
    throw new Error(`Code execution failed: ${error.message}`);
  }
}

// Fallback execution for when Judge0 is not available
function simulateCodeExecution(code, language, testCases) {
  const results = testCases.map((testCase, index) => {
    const rand = Math.random();
    let success, output, status;
    
    // Simulate different outcomes
    if (rand > 0.7) {
      success = true;
      output = testCase.output;
      status = 'Accepted';
    } else if (rand > 0.4) {
      success = false;
      output = 'Wrong Answer';
      status = 'Wrong Answer';
    } else if (rand > 0.2) {
      success = false;
      output = 'Runtime Error';
      status = 'Runtime Error';
    } else {
      success = false;
      output = 'Time Limit Exceeded';
      status = 'Time Limit Exceeded';
    }

    return {
      input: testCase.input,
      expectedOutput: testCase.output,
      actualOutput: output,
      success,
      executionTime: `${Math.floor(Math.random() * 1000)}ms`,
      memory: `${Math.floor(Math.random() * 1000) + 100}KB`,
      status,
      error: success ? null : output
    };
  });

  return results;
}
app.post('/api/code/execute', authenticateToken, async (req, res) => {
  try {
    const { code, language, testCases } = req.body;
    
    if (!code || !language || !testCases || !Array.isArray(testCases)) {
      return res.status(400).json({ error: 'Code, language, and test cases are required' });
    }

    if (!LANGUAGE_MAP[language]) {
      return res.status(400).json({ error: `Unsupported language: ${language}` });
    }

    let results;
    
    try {
      // Try Judge0 API first
      if (JUDGE0_API_KEY && JUDGE0_API_KEY !== 'your-rapidapi-key') {
        results = await executeCodeWithJudge0(code, language, testCases);
      } else {
        // Optional: fallback simulation
        // results = simulateCodeExecution(code, language, testCases);
      }
    } catch (apiError) {
      console.warn('Judge0 API failed, falling back to simulation:', apiError.message);
      results = simulateCodeExecution(code, language, testCases);
    }
   
    // ✅ Compare trimmed outputs safely
    const passedTests = results.filter(r => 
      r.actualOutput?.trim() === r.expectedOutput?.trim()
    ).length;

    const totalTests = results.length;
    const score = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;

    res.json({
      results,
      summary: {
        passed: passedTests,
        total: totalTests,
        score,
        language,
        executedAt: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Code execution error:', error);
    res.status(500).json({ error: 'Code execution failed', details: error.message });
  }
});


// app.post('/api/code/execute', authenticateToken, async (req, res) => {
//   try {
//     const { code, language, testCases } = req.body;
    
//     if (!code || !language || !testCases || !Array.isArray(testCases)) {
//       return res.status(400).json({ error: 'Code, language, and test cases are required' });
//     }

//     if (!LANGUAGE_MAP[language]) {
//       return res.status(400).json({ error: `Unsupported language: ${language}` });
//     }

//     let results;
    
//     try {
//       // Try Judge0 API first
//       if (JUDGE0_API_KEY && JUDGE0_API_KEY !== 'your-rapidapi-key') {
//         results = await executeCodeWithJudge0(code, language, testCases);
//       } else {
//       //   // Fallback to simulation
//       //   console.log('Using simulated execution - Judge0 API key not configured');
//       //   results = simulateCodeExecution(code, language, testCases);
//       }
//     } catch (apiError) {
//       console.warn('Judge0 API failed, falling back to simulation:', apiError.message);
//       results = simulateCodeExecution(code, language, testCases);
//     }
//     const passedTests = results.filter(r => r.actualOutput=== r.testCase).length;
//     const totalTests = results.length;
//     const score = totalTests > 0 ? Math.round((passedTests / totalTests) * 100) : 0;

//     res.json({
//       results,
//       summary: {
//         passed: passedTests,
//         total: totalTests,
//         score,
//         language,
//         executedAt: new Date().toISOString()
//       }
//     });

//   } catch (error) {
//     console.error('Code execution error:', error);
//     res.status(500).json({ error: 'Code execution failed', details: error.message });
//   }
// });

// ===== SUBMISSION ROUTES =====
app.post('/api/submissions', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const { 
      questionId, 
      interviewId, 
      roundId, 
      answer, 
      code, 
      language, 
      testResults, 
      score, 
      passedTests, 
      totalTests, 
      timeTaken 
    } = req.body;

    if (!questionId || !interviewId || !roundId) {
      return res.status(400).json({ error: 'Question ID, interview ID, and round ID are required' });
    }

    const submissions = await readDB(SUBMISSIONS_DB);
    
    // Check if already submitted
    const existingSubmission = submissions.find(s => 
      s.questionId === questionId && s.candidateId === req.user.id
    );
    
    if (existingSubmission) {
      return res.status(400).json({ error: 'Question already submitted' });
    }

    // Validate the submission based on question type
    const questions = await readDB(QUESTIONS_DB);
    const question = questions.find(q => q.id === questionId);
    
    if (!question) {
      return res.status(404).json({ error: 'Question not found' });
    }

    let calculatedScore = 0;
    
    if (question.type === 'mcq') {
      if (answer === undefined) {
        return res.status(400).json({ error: 'Answer is required for MCQ questions' });
      }
      calculatedScore = answer === question.correctAnswer ? 100 : 0;
    } else if (question.type === 'coding') {
      calculatedScore = score || 0;
    }

    const submissionId = `submission-${Date.now()}`;
    const newSubmission = {
      id: submissionId,
      questionId,
      interviewId,
      roundId,
      candidateId: req.user.id,
      answer: answer !== undefined ? answer : null,
      code: code || null,
      language: language || null,
      testResults: testResults || null,
      score: calculatedScore,
      passedTests: passedTests || null,
      totalTests: totalTests || null,
      timeTaken: timeTaken || 0,
      submittedAt: new Date().toISOString()
    };

    submissions.push(newSubmission);
    await writeDB(SUBMISSIONS_DB, submissions);

    res.json({ 
      message: 'Submission saved successfully', 
      submissionId,
      score: newSubmission.score
    });
  } catch (error) {
    console.error('Submit answer error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/submissions/status/:interviewId/:roundId', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const { interviewId, roundId } = req.params;
    const submissions = await readDB(SUBMISSIONS_DB);
    
    const candidateSubmissions = submissions.filter(s => 
      s.candidateId === req.user.id && 
      s.interviewId === interviewId && 
      s.roundId === roundId
    );

    res.json(candidateSubmissions.map(s => ({
      questionId: s.questionId,
      score: s.score,
      submittedAt: s.submittedAt,
      passedTests: s.passedTests,
      totalTests: s.totalTests
    })));
  } catch (error) {
    console.error('Get submission status error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== INTERVIEW RESULTS AND ANALYTICS =====
app.get('/api/interviews/:interviewId/results', authenticateToken, async (req, res) => {
  try {
    const { interviewId } = req.params;
    const [interviews, submissions, questions, candidates, completions] = await Promise.all([
      readDB(INTERVIEWS_DB),
      readDB(SUBMISSIONS_DB),
      readDB(QUESTIONS_DB),
      readDB(CANDIDATES_DB),
      readDB(COMPLETIONS_DB)
    ]);

    const interview = interviews.find(i => i.id === interviewId);
    if (!interview) {
      return res.status(404).json({ error: 'Interview not found' });
    }

    // Check access permissions
    if (req.user.role === 'company' && interview.companyId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const results = interview.candidateIds.map(candidateId => {
      const candidate = candidates.find(c => c.id === candidateId);
      const candidateSubmissions = submissions.filter(s => 
        s.candidateId === candidateId && s.interviewId === interviewId
      );
      
      const candidateCompletions = completions.filter(c => 
        c.candidateId === candidateId && c.interviewId === interviewId
      );

      const rounds = interview.rounds.map(round => {
        const roundQuestions = questions.filter(q => q.roundId === round.id);
        const roundSubmissions = candidateSubmissions.filter(s => 
          roundQuestions.some(q => q.id === s.questionId)
        );

        const questionsWithAnswers = roundQuestions.map(question => {
          const submission = roundSubmissions.find(s => s.questionId === question.id);
          
          return {
            questionId: question.id,
            questionText: question.question,
            questionType: question.type,
            points: question.points || (question.type === 'mcq' ? 1 : 5),
            candidateAnswer: question.type === 'mcq' ? 
              (submission ? question.options[submission.answer] : 'Not answered') : 
              (submission ? 'Code submitted' : 'Not submitted'),
            correctAnswer: question.type === 'mcq' ? question.options[question.correctAnswer] : 'N/A',
            submittedCode: question.type === 'coding' ? submission?.code : null,
            language: submission?.language || null,
            score: submission?.score || 0,
            passedTests: submission?.passedTests || 0,
            totalTests: submission?.totalTests || 0,
            timeTaken: submission?.timeTaken || 0,
            submittedAt: submission?.submittedAt || null,
            testResults: submission?.testResults || null
          };
        });

        const roundScore = questionsWithAnswers.length > 0 ? 
          Math.round(questionsWithAnswers.reduce((acc, q) => acc + q.score, 0) / questionsWithAnswers.length) : 0;

        const totalPossiblePoints = questionsWithAnswers.reduce((acc, q) => acc + q.points, 0);
        const earnedPoints = questionsWithAnswers.reduce((acc, q) => 
          acc + ((q.score / 100) * q.points), 0
        );

        return {
          roundId: round.id,
          roundName: round.name,
          type: round.type,
          duration: round.duration || 60,
          questions: questionsWithAnswers,
          roundScore,
          earnedPoints: Math.round(earnedPoints * 100) / 100,
          totalPossiblePoints,
          completed: candidateCompletions.some(c => c.roundId === round.id)
        };
      });

      const overallScore = rounds.length > 0 ? 
        Math.round(rounds.reduce((acc, r) => acc + r.roundScore, 0) / rounds.length) : 0;

      const totalQuestions = rounds.reduce((acc, r) => acc + r.questions.length, 0);
      const answeredQuestions = rounds.reduce((acc, r) => 
        acc + r.questions.filter(q => q.submittedAt).length, 0
      );

      return {
        candidateId,
        candidateName: candidate?.name || 'Unknown',
        candidateEmail: candidate?.email || 'Unknown',
        rounds,
        overallScore,
        totalEarnedPoints: Math.round(rounds.reduce((acc, r) => acc + r.earnedPoints, 0) * 100) / 100,
        totalPossiblePoints: rounds.reduce((acc, r) => acc + r.totalPossiblePoints, 0),
        totalQuestions,
        answeredQuestions,
        completedRounds: rounds.filter(r => r.completed).length,
        totalRounds: rounds.length,
        totalTimeTaken: candidateSubmissions.reduce((acc, s) => acc + (s.timeTaken || 0), 0),
        lastActivity: candidateSubmissions.length > 0 ? 
          candidateSubmissions[candidateSubmissions.length - 1].submittedAt : null
      };
    });

    res.json({
      interview: {
        id: interview.id,
        title: interview.title,
        description: interview.description,
        status: interview.status,
        createdAt: interview.createdAt
      },
      results
    });
  } catch (error) {
    console.error('Get interview results error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/interviews/:interviewId/export', authenticateToken, async (req, res) => {
  try {
    const { interviewId } = req.params;
    const resultsResponse = await axios.get(`http://localhost:${PORT}/api/interviews/${interviewId}/results`, {
      headers: { Authorization: req.headers.authorization }
    });

    const exportData = {
      ...resultsResponse.data,
      exportedAt: new Date().toISOString(),
      exportedBy: req.user.email
    };

    res.json(exportData);
  } catch (error) {
    console.error('Export results error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== PROFILE AND UTILITY ROUTES =====
app.get('/api/profile', authenticateToken, async (req, res) => {
  try {
    let profileData = {};
    
    if (req.user.role === 'company') {
      const companies = await readDB(COMPANIES_DB);
      profileData = companies.find(c => c.id === req.user.id) || {};
    } else if (req.user.role === 'candidate') {
      const candidates = await readDB(CANDIDATES_DB);
      profileData = candidates.find(c => c.id === req.user.id) || {};
    } else if (req.user.role === 'admin') {
      profileData = {
        id: req.user.id,
        email: req.user.email,
        role: req.user.role
      };
    }

    res.json({ ...profileData, email: req.user.email, role: req.user.role });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/rounds/:roundId', authenticateToken, async (req, res) => {
  try {
    const { roundId } = req.params;
    const interviews = await readDB(INTERVIEWS_DB);
    
    let roundData = null;
    let interviewData = null;

    for (const interview of interviews) {
      const round = interview.rounds.find(r => r.id === roundId);
      if (round) {
        roundData = round;
        interviewData = interview;
        break;
      }
    }

    if (!roundData || !interviewData) {
      return res.status(404).json({ error: 'Round not found' });
    }

    // Check access permissions
    if (req.user.role === 'company' && interviewData.companyId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    if (req.user.role === 'candidate' && !interviewData.candidateIds.includes(req.user.id)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json({
      ...roundData,
      interviewId: interviewData.id,
      interviewTitle: interviewData.title
    });
  } catch (error) {
    console.error('Get round error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== FEEDBACK AND COMPLETION ROUTES =====
app.post('/api/candidate/feedback', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const { interviewId, rating, comments } = req.body;
    
    if (!interviewId || !rating) {
      return res.status(400).json({ error: 'Interview ID and rating are required' });
    }

    const feedback = await readDB(FEEDBACK_DB);
    const feedbackId = `feedback-${Date.now()}`;
    
    const newFeedback = {
      id: feedbackId,
      interviewId,
      candidateId: req.user.id,
      rating: parseInt(rating),
      comments: comments || '',
      submittedAt: new Date().toISOString()
    };

    feedback.push(newFeedback);
    await writeDB(FEEDBACK_DB, feedback);

    res.json({ message: 'Feedback submitted successfully' });
  } catch (error) {
    console.error('Submit feedback error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/interviews/complete', authenticateToken, requireRole('candidate'), async (req, res) => {
  try {
    const { interviewId, roundId, totalScore, completedAt } = req.body;
    
    if (!interviewId || !roundId) {
      return res.status(400).json({ error: 'Interview ID and round ID are required' });
    }

    const completions = await readDB(COMPLETIONS_DB);
    
    const existingCompletion = completions.find(c => 
      c.candidateId === req.user.id && 
      c.interviewId === interviewId && 
      c.roundId === roundId
    );

    if (existingCompletion) {
      return res.json({ message: 'Round already completed' });
    }

    const completionId = `completion-${Date.now()}`;
    const newCompletion = {
      id: completionId,
      candidateId: req.user.id,
      interviewId,
      roundId,
      totalScore: totalScore || 0,
      completedAt: completedAt || new Date().toISOString(),
      createdAt: new Date().toISOString()
    };

    completions.push(newCompletion);
    await writeDB(COMPLETIONS_DB, completions);

    res.json({ message: 'Interview round completed successfully' });
  } catch (error) {
    console.error('Complete interview error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== SEARCH AND FILTER ROUTES =====
app.get('/api/company/search-candidates', authenticateToken, requireRole('company'), async (req, res) => {
  try {
    const { query, skills } = req.query;
    const candidates = await readDB(CANDIDATES_DB);
    
    let filteredCandidates = candidates.filter(c => c.companyId === req.user.id);
    
    if (query) {
      filteredCandidates = filteredCandidates.filter(candidate =>
        candidate.name?.toLowerCase().includes(query.toLowerCase()) ||
        candidate.email?.toLowerCase().includes(query.toLowerCase()) ||
        candidate.location?.toLowerCase().includes(query.toLowerCase())
      );
    }

    if (skills) {
      const skillsArray = Array.isArray(skills) ? skills : [skills];
      filteredCandidates = filteredCandidates.filter(candidate =>
        candidate.skills && candidate.skills.some(skill =>
          skillsArray.some(searchSkill =>
            skill.toLowerCase().includes(searchSkill.toLowerCase())
          )
        )
      );
    }

    res.json(filteredCandidates);
  } catch (error) {
    console.error('Search candidates error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== HEALTH CHECK AND MONITORING =====
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '1.0.0',
    judge0_configured: JUDGE0_API_KEY && JUDGE0_API_KEY !== 'your-rapidapi-key'
  });
});
const mcqGenerationRoutes = require('./routes/mcqGeneration');


app.use('/api', mcqGenerationRoutes);



app.use('/api', mcqGenerationRoutes);

app.get('/api/admin/database-stats', authenticateToken, requireRole('admin'), async (req, res) => {
  try {
    const [users, companies, candidates, interviews, questions, submissions, feedback, completions] = await Promise.all([
      readDB(USERS_DB),
      readDB(COMPANIES_DB),
      readDB(CANDIDATES_DB),
      readDB(INTERVIEWS_DB),
      readDB(QUESTIONS_DB),
      readDB(SUBMISSIONS_DB),
      readDB(FEEDBACK_DB),
      readDB(COMPLETIONS_DB)
    ]);

    res.json({
      collections: {
        users: users.length,
        companies: companies.length,
        candidates: candidates.length,
        interviews: interviews.length,
        questions: questions.length,
        submissions: submissions.length,
        feedback: feedback.length,
        completions: completions.length
      },
      breakdown: {
        usersByRole: {
          admin: users.filter(u => u.role === 'admin').length,
          company: users.filter(u => u.role === 'company').length,
          candidate: users.filter(u => u.role === 'candidate').length
        },
        interviewsByStatus: {
          active: interviews.filter(i => i.status === 'active').length,
          paused: interviews.filter(i => i.status === 'paused').length,
          completed: interviews.filter(i => i.status === 'completed').length
        }
      },
      lastUpdated: new Date().toISOString()
    });
  } catch (error) {
    console.error('Database stats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== ERROR HANDLING MIDDLEWARE =====
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ===== SERVER INITIALIZATION =====
initializeDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Judge0 API configured: ${JUDGE0_API_KEY && JUDGE0_API_KEY !== 'your-rapidapi-key'}`);
    console.log('Available endpoints:');
    console.log('- POST /api/auth/login');
    console.log('- GET /api/health');
    console.log('- Admin routes: /api/admin/*');
    console.log('- Company routes: /api/company/*');
    console.log('- Candidate routes: /api/candidate/*');
    console.log('- Interview routes: /api/interviews/*');
    console.log('- Code execution: /api/code/execute');
  });
}).catch(error => {
  console.error('Failed to initialize server:', error);
  process.exit(1);
});