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
  }, [roundId, navigate]);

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
      
      // Set round type from existing questions if available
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

  const handleAddQuestion = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    // Validation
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
      
      // Reset form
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
      
      // Clear message after 3 seconds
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
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Manage Questions</h1>
              <p className="text-gray-600">
                {roundData ? `${roundData.roundName} - ${roundData.type?.toUpperCase()} Round` : `Round ID: ${roundId}`}
              </p>
            </div>
            <div className="flex space-x-4">
              <button
                onClick={() => setShowAddQuestion(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Add Question
              </button>
              <button
                onClick={() => navigate('/company')}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Back to Dashboard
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

        {/* Round Type Display */}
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

        {/* Questions List */}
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
                <p className="text-sm text-gray-400 mb-4">Add your first question to get started.</p>
                <button
                  onClick={() => setShowAddQuestion(true)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Add Question
                </button>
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

      {/* Add Question Modal */}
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