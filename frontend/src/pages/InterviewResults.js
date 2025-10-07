import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';

const InterviewResults = () => {
  const { interviewId } = useParams();
  const navigate = useNavigate();
  const [results, setResults] = useState([]);
  const [interview, setInterview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      navigate('/login');
      return;
    }
    fetchResults();
  }, [interviewId, navigate]);

  const fetchResults = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await axios.get(`/api/interviews/${interviewId}/results`);
      
      // Handle the response structure from your server
      if (response.data.results) {
        setResults(response.data.results);
        setInterview(response.data.interview);
      } else {
        // Fallback if response is directly an array
        setResults(Array.isArray(response.data) ? response.data : []);
      }
      
    } catch (error) {
      console.error('Error fetching results:', error);
      setError(error.response?.data?.error || 'Failed to fetch results');
      if (error.response?.status === 403) {
        alert('Access denied. You are not authorized to view these results.');
        navigate('/company/dashboard');
      }
    } finally {
      setLoading(false);
    }
  };

  const calculateOverallStats = (candidateResult) => {
    if (!candidateResult.rounds || !Array.isArray(candidateResult.rounds)) {
      return { score: 0, correct: 0, total: 0 };
    }

    let totalPoints = 0;
    let earnedPoints = 0;
    let totalQuestions = 0;
    let answeredQuestions = 0;

    candidateResult.rounds.forEach(round => {
      if (round.questions && Array.isArray(round.questions)) {
        totalQuestions += round.questions.length;
        totalPoints += round.totalPossiblePoints || 0;
        earnedPoints += round.earnedPoints || 0;
        answeredQuestions += round.questions.filter(q => q.submittedAt || q.candidateAnswer !== 'Not answered').length;
      }
    });

    const overallScore = candidateResult.overallScore || 
                        (totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0);

    return {
      score: overallScore,
      earnedPoints: Math.round(earnedPoints * 100) / 100,
      totalPoints,
      totalQuestions,
      answeredQuestions
    };
  };

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-blue-600';
    if (score >= 40) return 'text-yellow-600';
    return 'text-red-600';
  };

  const formatTime = (minutes) => {
    if (!minutes) return 'N/A';
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading results...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-600 text-xl mb-4">Error Loading Results</div>
          <p className="text-gray-600 mb-4">{error}</p>
          <button
            onClick={() => navigate('/company/dashboard')}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            Back to Dashboard
          </button>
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
              <h1 className="text-2xl font-bold text-gray-900">Interview Results</h1>
              <p className="text-gray-600">
                {interview?.title || 'Interview'} 
                {interview?.status && (
                  <span className={`ml-2 px-2 py-1 text-xs rounded-full ${
                    interview.status === 'active' ? 'bg-green-100 text-green-800' :
                    interview.status === 'completed' ? 'bg-blue-100 text-blue-800' :
                    'bg-gray-100 text-gray-800'
                  }`}>
                    {interview.status}
                  </span>
                )}
              </p>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={() => {/* Add export functionality */}}
                className="px-4 py-2 text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
              >
                Export Results
              </button>
              <button
                onClick={() => navigate('/company/dashboard')}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {results.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm border p-8 text-center">
            <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No Results Available</h3>
            <p className="text-gray-600">No candidates have taken this interview yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Candidates List */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Candidates ({results.length})
                </h3>
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {results.map((result) => {
                    const stats = calculateOverallStats(result);
                    return (
                      <div
                        key={result.candidateId}
                        onClick={() => setSelectedCandidate(result)}
                        className={`p-4 rounded-lg cursor-pointer transition-colors border-2 ${
                          selectedCandidate?.candidateId === result.candidateId
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <div className="min-w-0 flex-1">
                            <h4 className="font-medium text-gray-900 truncate">
                              {result.candidateName}
                            </h4>
                            <p className="text-sm text-gray-600 truncate">
                              {result.candidateEmail}
                            </p>
                          </div>
                          <div className="text-right ml-3">
                            <div className={`text-lg font-bold ${getScoreColor(stats.score)}`}>
                              {stats.score}%
                            </div>
                            <p className="text-xs text-gray-500">
                              {stats.answeredQuestions}/{stats.totalQuestions}
                            </p>
                          </div>
                        </div>
                        
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                            <span>Progress</span>
                            <span>
                              {result.completedRounds || 0}/{result.totalRounds || 0} rounds
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-blue-600 h-2 rounded-full transition-all"
                              style={{ 
                                width: `${result.totalRounds > 0 ? (result.completedRounds / result.totalRounds) * 100 : 0}%` 
                              }}
                            ></div>
                          </div>
                          {result.lastActivity && (
                            <p className="text-xs text-gray-400 mt-1">
                              Last active: {new Date(result.lastActivity).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Detailed Results */}
            <div className="lg:col-span-2">
              {selectedCandidate ? (
                <div className="space-y-6">
                  {/* Candidate Overview */}
                  <div className="bg-white rounded-xl shadow-sm border p-6">
                    <div className="flex justify-between items-start mb-6">
                      <div>
                        <h3 className="text-xl font-semibold text-gray-900">
                          {selectedCandidate.candidateName}
                        </h3>
                        <p className="text-gray-600">{selectedCandidate.candidateEmail}</p>
                        {selectedCandidate.lastActivity && (
                          <p className="text-sm text-gray-500 mt-1">
                            Last Activity: {new Date(selectedCandidate.lastActivity).toLocaleString()}
                          </p>
                        )}
                      </div>
                      <div className="text-center">
                        <div className={`text-3xl font-bold ${getScoreColor(calculateOverallStats(selectedCandidate).score)}`}>
                          {calculateOverallStats(selectedCandidate).score}%
                        </div>
                        <p className="text-sm text-gray-600">Overall Score</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                      <div className="bg-blue-50 rounded-lg p-4">
                        <div className="text-2xl font-bold text-blue-600">
                          {formatTime(selectedCandidate.totalTimeTaken)}
                        </div>
                        <p className="text-sm text-gray-600">Time Taken</p>
                      </div>
                      <div className="bg-green-50 rounded-lg p-4">
                        <div className="text-2xl font-bold text-green-600">
                          {calculateOverallStats(selectedCandidate).answeredQuestions}
                        </div>
                        <p className="text-sm text-gray-600">Answered</p>
                      </div>
                      <div className="bg-purple-50 rounded-lg p-4">
                        <div className="text-2xl font-bold text-purple-600">
                          {calculateOverallStats(selectedCandidate).earnedPoints}
                        </div>
                        <p className="text-sm text-gray-600">Points Earned</p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-4">
                        <div className="text-2xl font-bold text-gray-600">
                          {selectedCandidate.completedRounds || 0}/{selectedCandidate.totalRounds || 0}
                        </div>
                        <p className="text-sm text-gray-600">Rounds</p>
                      </div>
                    </div>
                  </div>

                  {/* Round-wise Results */}
                  {selectedCandidate.rounds && selectedCandidate.rounds.length > 0 ? (
                    selectedCandidate.rounds.map((round, roundIndex) => (
                      <div key={roundIndex} className="bg-white rounded-xl shadow-sm border p-6">
                        <div className="flex justify-between items-center mb-4">
                          <h4 className="text-lg font-semibold text-gray-900">
                            {round.roundName}
                          </h4>
                          <div className="flex items-center space-x-3">
                            <span className={`px-3 py-1 rounded-full text-sm ${
                              round.type === 'mcq' 
                                ? 'bg-blue-100 text-blue-800' 
                                : 'bg-green-100 text-green-800'
                            }`}>
                              {round.type?.toUpperCase() || 'UNKNOWN'}
                            </span>
                            {round.completed && (
                              <span className="px-3 py-1 rounded-full text-sm bg-green-100 text-green-800">
                                ✓ Completed
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                          <div className="text-center p-3 bg-gray-50 rounded-lg">
                            <div className={`text-xl font-bold ${getScoreColor(round.roundScore || 0)}`}>
                              {round.roundScore || 0}%
                            </div>
                            <p className="text-sm text-gray-600">Round Score</p>
                          </div>
                          <div className="text-center p-3 bg-gray-50 rounded-lg">
                            <div className="text-xl font-bold text-blue-600">
                              {round.earnedPoints || 0}
                            </div>
                            <p className="text-sm text-gray-600">Points Earned</p>
                          </div>
                          <div className="text-center p-3 bg-gray-50 rounded-lg">
                            <div className="text-xl font-bold text-gray-600">
                              {round.questions?.length || 0}
                            </div>
                            <p className="text-sm text-gray-600">Questions</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          {round.questions && round.questions.length > 0 ? (
                            round.questions.map((question, qIndex) => (
                              <div key={qIndex} className="border border-gray-200 rounded-lg p-4">
                                <div className="flex justify-between items-start mb-3">
                                  <h5 className="font-medium text-gray-900">Question {qIndex + 1}</h5>
                                  <div className="flex items-center space-x-2">
                                    <span className="text-sm text-gray-500">
                                      {question.points || 1} pts
                                    </span>
                                    <span className={`px-2 py-1 rounded-full text-xs ${
                                      question.score >= 80
                                        ? 'bg-green-100 text-green-800' 
                                        : question.score >= 50
                                        ? 'bg-yellow-100 text-yellow-800'
                                        : question.score > 0
                                        ? 'bg-orange-100 text-orange-800'
                                        : 'bg-red-100 text-red-800'
                                    }`}>
                                      {question.score || 0}%
                                    </span>
                                  </div>
                                </div>
                                
                                <p className="text-gray-700 mb-3">{question.questionText}</p>
                                
                                {round.type === 'mcq' && (
                                  <div className="space-y-2">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                      <div>
                                        <p className="text-sm font-medium text-gray-700">Candidate's Answer:</p>
                                        <p className={`text-sm p-2 rounded ${
                                          question.candidateAnswer !== 'Not answered' 
                                            ? 'bg-blue-50 text-blue-800' 
                                            : 'bg-gray-50 text-gray-600'
                                        }`}>
                                          {question.candidateAnswer}
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-sm font-medium text-gray-700">Correct Answer:</p>
                                        <p className="text-sm bg-green-50 text-green-800 p-2 rounded">
                                          {question.correctAnswer}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                )}
                                
                                {round.type === 'coding' && (
                                  <div className="space-y-3">
                                    {question.submittedCode && (
                                      <div>
                                        <p className="text-sm font-medium text-gray-700 mb-2">
                                          Submitted Code ({question.language || 'Unknown Language'}):
                                        </p>
                                        <div className="bg-gray-900 rounded p-3 overflow-x-auto max-h-64">
                                          <pre className="text-green-400 text-sm">
                                            <code>{question.submittedCode}</code>
                                          </pre>
                                        </div>
                                      </div>
                                    )}
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                                      <div>
                                        <p className="text-sm font-medium text-gray-700 mb-1">Test Cases</p>
                                        <p className="text-sm text-gray-600">
                                          {question.passedTests || 0} / {question.totalTests || 0} passed
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-sm font-medium text-gray-700 mb-1">Time Taken</p>
                                        <p className="text-sm text-gray-600">
                                          {formatTime(question.timeTaken) || 'N/A'}
                                        </p>
                                      </div>
                                      <div>
                                        <p className="text-sm font-medium text-gray-700 mb-1">Status</p>
                                        <p className="text-sm text-gray-600">
                                          {question.submittedCode ? 'Submitted' : 'Not submitted'}
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))
                          ) : (
                            <p className="text-gray-500 text-center py-4">No questions in this round</p>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="bg-white rounded-xl shadow-sm border p-8 text-center">
                      <p className="text-gray-500">No round data available for this candidate.</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-xl shadow-sm border p-8 text-center">
                  <svg className="w-16 h-16 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">Select a Candidate</h3>
                  <p className="text-gray-600">Choose a candidate from the left panel to view their detailed results.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default InterviewResults;