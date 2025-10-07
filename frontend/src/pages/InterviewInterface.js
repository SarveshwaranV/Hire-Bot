import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import axios from 'axios';

const InterviewInterface = () => {
  const { interviewId, roundId } = useParams();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [code, setCode] = useState('// Write your code here\n');
  const [language, setLanguage] = useState('javascript');
  const [timeLeft, setTimeLeft] = useState(1800);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [output, setOutput] = useState('');
  const [testResults, setTestResults] = useState([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState({});
  const [roundData, setRoundData] = useState(null);
  const [submittedQuestions, setSubmittedQuestions] = useState(new Set());
  
  // New security features state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenPrompt, setShowFullscreenPrompt] = useState(true);
  const [violations, setViolations] = useState(0);
  const [showViolationWarning, setShowViolationWarning] = useState(false);
  const [violationMessage, setViolationMessage] = useState('');
  
  const timerRef = useRef(null);
  const violationTimerRef = useRef(null);
  const MAX_VIOLATIONS = 2; // After 2 warnings, auto-submit

  // Setup axios interceptor for auth token
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      navigate('/login');
    }
  }, [navigate]);

  // Fullscreen detection and enforcement
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = 
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement;
      
      setIsFullscreen(!!isCurrentlyFullscreen);
      
      // If exited fullscreen and interview is active
      if (!isCurrentlyFullscreen && !isSubmitted && !loading && questions.length > 0) {
        handleViolation('You have exited fullscreen mode');
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
    };
  }, [isSubmitted, loading, questions.length]);

  // Tab/Window visibility detection
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && !isSubmitted && !loading && isFullscreen) {
        handleViolation('You have switched to another tab or application');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isSubmitted, loading, isFullscreen]);

  // Prevent copy-paste
  useEffect(() => {
    const preventCopyPaste = (e) => {
      if (!isSubmitted && !loading) {
        e.preventDefault();
        showTemporaryMessage('Copy-paste is disabled during the interview');
        return false;
      }
    };

    const preventContextMenu = (e) => {
      if (!isSubmitted && !loading) {
        e.preventDefault();
        return false;
      }
    };

    document.addEventListener('copy', preventCopyPaste);
    document.addEventListener('cut', preventCopyPaste);
    document.addEventListener('paste', preventCopyPaste);
    document.addEventListener('contextmenu', preventContextMenu);

    return () => {
      document.removeEventListener('copy', preventCopyPaste);
      document.removeEventListener('cut', preventCopyPaste);
      document.removeEventListener('paste', preventCopyPaste);
      document.removeEventListener('contextmenu', preventContextMenu);
    };
  }, [isSubmitted, loading]);

  // Prevent certain keyboard shortcuts
  useEffect(() => {
    const preventKeyboardShortcuts = (e) => {
      if (!isSubmitted && !loading) {
        // Prevent Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+A, Cmd+C, Cmd+V, Cmd+X
        if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'a'].includes(e.key.toLowerCase())) {
          // Allow Ctrl+A in the code editor
          const isCodeEditor = e.target.closest('.monaco-editor');
          if (!isCodeEditor || e.key.toLowerCase() !== 'a') {
            e.preventDefault();
            showTemporaryMessage('This keyboard shortcut is disabled during the interview');
            return false;
          }
        }

        // Prevent F12, Ctrl+Shift+I (DevTools)
        if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && e.key === 'I')) {
          e.preventDefault();
          return false;
        }

        // Prevent Alt+Tab indication (can't actually prevent Alt+Tab)
        if (e.altKey && e.key === 'Tab') {
          handleViolation('Attempting to switch applications');
        }
      }
    };

    document.addEventListener('keydown', preventKeyboardShortcuts);

    return () => {
      document.removeEventListener('keydown', preventKeyboardShortcuts);
    };
  }, [isSubmitted, loading]);

  const showTemporaryMessage = (message) => {
    const tempDiv = document.createElement('div');
    tempDiv.textContent = message;
    tempDiv.style.cssText = `
      position: fixed;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: #ef4444;
      color: white;
      padding: 12px 24px;
      border-radius: 8px;
      z-index: 10000;
      font-size: 14px;
      box-shadow: 0 4px 6px rgba(0,0,0,0.1);
    `;
    document.body.appendChild(tempDiv);
    
    setTimeout(() => {
      document.body.removeChild(tempDiv);
    }, 3000);
  };

  const handleViolation = (reason) => {
    const newViolationCount = violations + 1;
    setViolations(newViolationCount);
    
    if (newViolationCount >= MAX_VIOLATIONS) {
      // Auto-submit after max violations
      setViolationMessage(`Maximum violations reached (${reason}). Interview will be submitted automatically.`);
      setShowViolationWarning(true);
      
      // Auto-submit after 3 seconds
      setTimeout(() => {
        handleSubmitAll(true);
      }, 3000);
    } else {
      // Show warning
      setViolationMessage(`Warning ${newViolationCount}/${MAX_VIOLATIONS}: ${reason}. Next violation will result in automatic submission.`);
      setShowViolationWarning(true);
      
      // Hide warning after 5 seconds
      if (violationTimerRef.current) {
        clearTimeout(violationTimerRef.current);
      }
      violationTimerRef.current = setTimeout(() => {
        setShowViolationWarning(false);
      }, 5000);
    }
  };

  const enterFullscreen = async () => {
    try {
      const elem = document.documentElement;
      if (elem.requestFullscreen) {
        await elem.requestFullscreen();
      } else if (elem.webkitRequestFullscreen) {
        await elem.webkitRequestFullscreen();
      } else if (elem.mozRequestFullScreen) {
        await elem.mozRequestFullScreen();
      } else if (elem.msRequestFullscreen) {
        await elem.msRequestFullscreen();
      }
      setShowFullscreenPrompt(false);
    } catch (error) {
      alert('Failed to enter fullscreen mode. Please try again or enable fullscreen permissions.');
    }
  };

  useEffect(() => {
    fetchQuestions();
    checkSubmissionStatus();
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (violationTimerRef.current) {
        clearTimeout(violationTimerRef.current);
      }
    };
  }, [roundId]);

  useEffect(() => {
    if (timeLeft > 0 && !isSubmitted) {
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            handleSubmitAll(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [timeLeft, isSubmitted]);

  const fetchQuestions = async () => {
    try {
      const [questionsResponse, roundResponse] = await Promise.all([
        axios.get(`/api/questions/${roundId}`),
        axios.get(`/api/rounds/${roundId}`)
      ]);
      
      setQuestions(questionsResponse.data);
      setRoundData(roundResponse.data);
      
      const duration = roundResponse.data.duration || 30;
      setTimeLeft(duration * 60);
      
    } catch (error) {
      console.error('Error fetching questions:', error);
      if (error.response?.status === 403) {
        alert('Access denied. You are not authorized to view this interview.');
        navigate('/candidate');
      }
    } finally {
      setLoading(false);
    }
  };

  const checkSubmissionStatus = async () => {
    try {
      const response = await axios.get(`/api/submissions/status/${interviewId}/${roundId}`);
      const submissionData = response.data;
      
      const statusMap = {};
      const submittedSet = new Set();
      
      submissionData.forEach(sub => {
        statusMap[sub.questionId] = {
          submitted: true,
          submittedAt: sub.submittedAt
        };
        submittedSet.add(sub.questionId);
      });
      
      setSubmissionStatus(statusMap);
      setSubmittedQuestions(submittedSet);
      
      if (submissionData.length === questions.length && questions.length > 0) {
        setIsSubmitted(true);
      }
    } catch (error) {
      console.error('Error checking submission status:', error);
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleMCQAnswer = (questionId, answerIndex) => {
    if (submittedQuestions.has(questionId)) {
      alert('This question has already been submitted and cannot be modified.');
      return;
    }
    
    setAnswers({
      ...answers,
      [questionId]: answerIndex
    });
  };

  const runCode = async () => {
    const currentQuestion = questions[currentQuestionIndex];
    if (!currentQuestion || !currentQuestion.testCases) {
      setOutput('No test cases available for this question.');
      return;
    }

    if (submittedQuestions.has(currentQuestion.id)) {
      setOutput('Cannot test code - question already submitted.');
      return;
    }

    setIsRunning(true);
    setOutput('Running code...');
    
    try {
      const testCasesForExecution = currentQuestion.testCases.map(tc => ({
        input: tc.input,
        output: tc.output
      }));

      const response = await axios.post('/api/code/execute', {
        code,
        language,
        testCases: testCasesForExecution
      });

      const { results, summary } = response.data;
      setTestResults(results);

      let outputText = `✅ Code executed successfully!\n\n`;
      
      const passed = summary?.passed || 0;
      const total = summary?.total || results.length;
      const failed = total - passed;

      outputText += `📊 Summary:\n`;
      outputText += `━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
      outputText += `Total Test Cases: ${total}\n`;
      outputText += `Passed: ${passed} ✅\n`;
      outputText += `Failed: ${failed} ❌\n`;
      outputText += `Score: ${summary?.score || 0}%\n`;
      outputText += `Language: ${summary?.language || language}\n`;
      
      if (summary?.usingSimulation) {
        outputText += `⚠️  Note: Using simulated execution\n`;
      }
      
      outputText += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n`;

      results.forEach((result, index) => {
        const isPassed = result.actualOutput === result.expectedOutput;
        
        outputText += `Test Case ${index + 1}: ${isPassed ? '✅ PASSED' : '❌ FAILED'}\n`;
        outputText += `Input: ${result.input}\n`;
        outputText += `Your Output: ${result.actualOutput}\n`;
        
        if (!isPassed && result.expectedOutput) {
          outputText += `Expected: ${result.expectedOutput}\n`;
        }
        
        if (result.executionTime) {
          outputText += `Time: ${result.executionTime}\n`;
        }
        
        if (result.memory) {
          outputText += `Memory: ${result.memory}\n`;
        }
        
        if (result.status && result.status !== 'Accepted') {
          outputText += `Status: ${result.status}\n`;
        }
        
        if (!isPassed && result.error) {
          outputText += `Error: ${result.error}\n`;
        }
        
        outputText += `\n`;
      });

      setOutput(outputText);
      
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      const errorDetails = error.response?.data?.details || '';
      
      let errorOutput = `❌ Error executing code\n\n`;
      errorOutput += `Message: ${errorMessage}\n`;
      
      if (errorDetails) {
        errorOutput += `Details: ${errorDetails}\n`;
      }
      
      errorOutput += `\nPlease check your code and try again.`;
      
      setOutput(errorOutput);
      setTestResults([]);
    } finally {
      setIsRunning(false);
    }
  };

  const compileAndSubmit = async () => {
    const currentQuestion = questions[currentQuestionIndex];
    
    if (submittedQuestions.has(currentQuestion.id)) {
      alert('This question has already been submitted and cannot be modified.');
      return;
    }

    if (!code.trim() || code.trim() === '// Write your code here') {
      alert('Please write some code before submitting.');
      return;
    }

    setIsCompiling(true);
    
    try {
      const executeResponse = await axios.post('/api/code/execute', {
        code,
        language,
        testCases: currentQuestion.testCases
      });
      
      const results = executeResponse.data.results;
      const passedTests = results.filter(r => r.success).length;
      const totalTests = results.length;
      
      await axios.post('/api/submissions', {
        questionId: currentQuestion.id,
        interviewId,
        roundId,
        code,
        language,
        testResults: results,
        score: executeResponse.data.summary.score,
        passedTests,
        totalTests,
        timeTaken: (roundData?.duration * 60 || 1800) - timeLeft
      });
      
      setSubmissionStatus(prev => ({
        ...prev,
        [currentQuestion.id]: {
          submitted: true,
          submittedAt: new Date().toISOString()
        }
      }));
      
      setSubmittedQuestions(prev => new Set(prev).add(currentQuestion.id));
      
      alert(`Code submitted successfully!\nTest cases: ${passedTests}/${totalTests} passed`);
      
      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
        setCode('// Write your code here\n');
        setOutput('');
        setTestResults([]);
      } else {
        handleSubmitAll(true);
      }
      
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      alert(`Submission failed: ${errorMessage}`);
    } finally {
      setIsCompiling(false);
    }
  };

  const handleSubmitCurrent = async () => {
    const currentQuestion = questions[currentQuestionIndex];
    if (!currentQuestion) return;

    if (submittedQuestions.has(currentQuestion.id)) {
      alert('This question has already been submitted and cannot be modified.');
      return;
    }

    try {
      if (currentQuestion.type === 'mcq') {
        if (answers[currentQuestion.id] === undefined) {
          alert('Please select an answer before submitting.');
          return;
        }
        
        await axios.post('/api/submissions', {
          questionId: currentQuestion.id,
          interviewId,
          roundId,
          answer: answers[currentQuestion.id],
          timeTaken: (roundData?.duration * 60 || 1800) - timeLeft
        });
        
        setSubmissionStatus(prev => ({
          ...prev,
          [currentQuestion.id]: {
            submitted: true,
            submittedAt: new Date().toISOString()
          }
        }));
        
        setSubmittedQuestions(prev => new Set(prev).add(currentQuestion.id));
        
        alert('Answer submitted successfully!');
      } else {
        await compileAndSubmit();
        return;
      }

      if (currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex(currentQuestionIndex + 1);
      } else {
        handleSubmitAll(true);
      }
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message;
      alert(`Submission failed: ${errorMessage}`);
    }
  };

  const handleSubmitAll = async (autoSubmit = false) => {
    const unsubmittedCount = questions.length - submittedQuestions.size;
    
    if (!autoSubmit && unsubmittedCount > 0) {
      const confirm = window.confirm(
        `You have ${unsubmittedCount} unsubmitted question(s). Are you sure you want to submit the interview?`
      );
      if (!confirm) return;
    }
    
    setIsSubmitted(true);
    clearInterval(timerRef.current);
    
    try {
      await axios.post('/api/interviews/complete', {
        interviewId,
        roundId,
        completedAt: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error completing interview:', error);
    }

    setTimeout(() => {
      // Exit fullscreen before navigating
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      } else if (document.mozCancelFullScreen) {
        document.mozCancelFullScreen();
      } else if (document.msExitFullscreen) {
        document.msExitFullscreen();
      }
      
      navigate('/candidate/dashboard');
    }, 3000);
  };

  // Fullscreen prompt modal
  if (showFullscreenPrompt && !loading && questions.length > 0) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-50">
        <div className="bg-white p-8 rounded-xl shadow-2xl max-w-md text-center">
          <div className="mb-6">
            <svg className="w-16 h-16 mx-auto text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Interview Security Requirements</h2>
          <div className="text-left mb-6 space-y-3 text-gray-700">
            <p>• The test must be taken in <strong>fullscreen mode</strong></p>
            <p>• Exiting fullscreen will trigger warnings</p>
            <p>• Switching tabs/apps will be detected</p>
            <p>• After 2 violations, test will auto-submit</p>
            <p>• Copy-paste is disabled during the test</p>
            <p>• Right-click is disabled</p>
          </div>
          <button
            onClick={enterFullscreen}
            className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold"
          >
            Enter Fullscreen & Start Interview
          </button>
          <p className="text-xs text-gray-500 mt-4">
            By proceeding, you agree to these monitoring conditions
          </p>
        </div>
      </div>
    );
  }

  // Violation warning overlay
  {showViolationWarning && (
    <div className="fixed top-0 left-0 right-0 z-50 bg-red-600 text-white py-4 px-6 shadow-lg">
      <div className="flex items-center justify-between max-w-7xl mx-auto">
        <div className="flex items-center space-x-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span className="font-semibold">{violationMessage}</span>
        </div>
        {violations < MAX_VIOLATIONS && (
          <button
            onClick={() => setShowViolationWarning(false)}
            className="text-white hover:text-gray-200"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
    </div>
  )}

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading interview questions...</p>
        </div>
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white p-8 rounded-xl shadow-lg text-center max-w-md">
          <div className="mb-6">
            <svg className="w-16 h-16 mx-auto text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Interview Round Completed!</h2>
          <div className="mb-6">
            <div className="text-lg font-medium text-gray-700 mb-2">
              {roundData?.name || 'Round'} - {roundData?.type?.toUpperCase()}
            </div>
            <p className="text-gray-600">Questions submitted: {submittedQuestions.size}/{questions.length}</p>
            {violations > 0 && (
              <p className="text-red-600 text-sm mt-2">Security violations: {violations}</p>
            )}
          </div>
          <p className="text-gray-600 mb-6">
            Your answers have been submitted successfully. Results will be available after evaluation.
          </p>
          <button
            onClick={() => navigate('/candidate/dashboard')}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="bg-white p-8 rounded-xl shadow-lg text-center max-w-md">
          <h2 className="text-xl font-bold text-gray-900 mb-4">No Questions Available</h2>
          <p className="text-gray-600 mb-6">This round doesn't have any questions yet.</p>
          <button
            onClick={() => navigate('/candidate/dashboard')}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const isCurrentQuestionSubmitted = submittedQuestions.has(currentQuestion?.id);

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Violation Warning Banner */}
      {showViolationWarning && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-red-600 text-white py-4 px-6 shadow-lg animate-pulse">
          <div className="flex items-center justify-between max-w-7xl mx-auto">
            <div className="flex items-center space-x-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span className="font-semibold">{violationMessage}</span>
            </div>
            {violations < MAX_VIOLATIONS && (
              <button
                onClick={() => setShowViolationWarning(false)}
                className="text-white hover:text-gray-200"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Header */}
      <header className={`bg-gray-800 border-b border-gray-700 px-6 py-4 ${showViolationWarning ? 'mt-16' : ''}`}>
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-xl font-semibold">{roundData?.interviewTitle || 'Interview'} - {roundData?.name}</h1>
            <p className="text-gray-400 text-sm">
              Question {currentQuestionIndex + 1} of {questions.length} • {roundData?.type?.toUpperCase()}
            </p>
          </div>
          <div className="flex items-center space-x-6">
            <div className="text-center">
              <div className="text-xs text-gray-400">Time Remaining</div>
            </div>
            {violations > 0 && (
              <div className="text-center">
                <div className="text-lg font-bold text-red-400">{violations}/{MAX_VIOLATIONS}</div>
                <div className="text-xs text-gray-400">Violations</div>
              </div>
            )}
            <button
              onClick={() => handleSubmitAll(false)}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Submit All & Finish
            </button>
          </div>
        </div>
      </header>

      <div className="flex h-[calc(100vh-80px)]">
        {/* Question Panel */}
        <div className="w-1/2 bg-gray-800 p-6 overflow-y-auto border-r border-gray-700">
          <div className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Question {currentQuestionIndex + 1}</h2>
              {isCurrentQuestionSubmitted && (
                <span className="px-3 py-1 bg-green-600 text-white rounded-full text-sm">
                  ✓ Submitted
                </span>
              )}
            </div>
            <div className="bg-gray-700 rounded-lg p-4">
              <p className="text-gray-100 whitespace-pre-wrap">{currentQuestion.question}</p>
              {currentQuestion.points && (
                <p className="text-blue-400 text-sm mt-2">Points: {currentQuestion.points}</p>
              )}
            </div>
          </div>

          {currentQuestion.type === 'mcq' && (
            <div className="space-y-3">
              <h3 className="text-md font-medium text-gray-300">Choose the correct answer:</h3>
              {currentQuestion.options?.map((option, index) => (
                <label
                  key={index}
                  className={`flex items-center p-3 rounded-lg cursor-pointer transition-colors ${
                    isCurrentQuestionSubmitted 
                      ? 'bg-gray-600 opacity-50 cursor-not-allowed' 
                      : 'bg-gray-700 hover:bg-gray-600'
                  }`}
                >
                  <input
                    type="radio"
                    name={`question-${currentQuestion.id}`}
                    value={index}
                    checked={answers[currentQuestion.id] === index}
                    onChange={() => handleMCQAnswer(currentQuestion.id, index)}
                    disabled={isCurrentQuestionSubmitted}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="ml-3 text-gray-100">
                    {String.fromCharCode(65 + index)}. {option}
                  </span>
                </label>
              ))}
            </div>
          )}

          {currentQuestion.type === 'coding' && currentQuestion.testCases && (
            <div className="space-y-4">
              <h3 className="text-md font-medium text-gray-300">Sample Test Cases:</h3>
              {currentQuestion.testCases.slice(0, 2).map((testCase, index) => (
                <div key={index} className="bg-gray-700 rounded-lg p-3">
                  <p className="text-sm text-gray-300 mb-1">Example {index + 1}:</p>
                  <div className="text-xs font-mono space-y-1">
                    <p><span className="text-green-400">Input:</span> {testCase.input}</p>
                    <p><span className="text-green-400">Output:</span> {testCase.output}</p>
                    {testCase.description && (
                      <p><span className="text-yellow-400">Note:</span> {testCase.description}</p>
                    )}
                  </div>
                </div>
              ))}
              <div className="bg-blue-900 rounded-lg p-3">
                <p className="text-blue-200 text-sm">
                  <strong>Note:</strong> Your solution will be tested against additional hidden test cases.
                  Make sure your code handles edge cases and follows the requirements exactly.
                </p>
              </div>
            </div>
          )}

          <div className="mt-8 flex space-x-4">
            {currentQuestionIndex > 0 && (
              <button
                onClick={() => setCurrentQuestionIndex(currentQuestionIndex - 1)}
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors"
              >
                Previous
              </button>
            )}
            
            {!isCurrentQuestionSubmitted && (
              <button
                onClick={currentQuestion.type === 'coding' ? compileAndSubmit : handleSubmitCurrent}
                disabled={isCompiling}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {isCompiling ? 'Submitting...' : 
                 currentQuestion.type === 'coding' ? 'Submit Solution' : 'Submit Answer'}
              </button>
            )}
            
            {currentQuestionIndex < questions.length - 1 && (
              <button
                onClick={() => setCurrentQuestionIndex(currentQuestionIndex + 1)}
                className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-500 transition-colors"
              >
                Next
              </button>
            )}
          </div>
        </div>

        {/* Code Editor Panel (for coding questions) */}
        {currentQuestion.type === 'coding' && (
          <div className="w-1/2 flex flex-col">
            {/* Editor Toolbar */}
            <div className="bg-gray-800 p-4 border-b border-gray-700">
              <div className="flex justify-between items-center">
                <div className="flex items-center space-x-4">
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    disabled={isCurrentQuestionSubmitted}
                    className="bg-gray-700 text-white px-3 py-1 rounded border border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                  >
                    <option value="javascript">JavaScript</option>
                    <option value="python">Python</option>
                    <option value="java">Java</option>
                    <option value="cpp">C++</option>
                  </select>
                  {isCurrentQuestionSubmitted && (
                    <span className="text-green-400 text-sm">✓ Submitted</span>
                  )}
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={runCode}
                    disabled={isRunning || isCurrentQuestionSubmitted}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors flex items-center space-x-2"
                  >
                    {isRunning ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h1m4 0h1m2-7a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    )}
                    <span>{isRunning ? 'Running...' : 'Test Code'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Code Editor */}
            <div className="flex-1 relative">
              <Editor
                height="60%"
                language={language}
                value={code}
                onChange={(value) => !isCurrentQuestionSubmitted && setCode(value || '')}
                theme="vs-dark"
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 2,
                  wordWrap: 'on',
                  readOnly: isCurrentQuestionSubmitted
                }}
              />
            </div>

            {/* Output Panel */}
            <div className="h-40 bg-gray-900 border-t border-gray-700">
              <div className="p-4 h-full">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-medium text-gray-300">Output</h3>
                  <button
                    onClick={() => setOutput('')}
                    className="text-gray-400 hover:text-white text-sm"
                  >
                    Clear
                  </button>
                </div>
                <div className="bg-black rounded p-3 h-24 overflow-y-auto font-mono text-sm">
                  <pre className="text-green-400 whitespace-pre-wrap">
                    {output || 'Click "Test Code" to run your solution against sample test cases.'}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MCQ Answer Panel */}
        {currentQuestion.type === 'mcq' && (
          <div className="w-1/2 bg-gray-800 p-6">
            <div className="mb-6">
              <h3 className="text-lg font-semibold mb-4">Your Answer</h3>
              <div className="bg-gray-700 rounded-lg p-4">
                {answers[currentQuestion.id] !== undefined ? (
                  <p className="text-green-400">
                    Selected: {String.fromCharCode(65 + answers[currentQuestion.id])}. {currentQuestion.options[answers[currentQuestion.id]]}
                  </p>
                ) : (
                  <p className="text-gray-400">No answer selected yet</p>
                )}
                {isCurrentQuestionSubmitted && (
                  <p className="text-green-400 mt-2">✓ Answer submitted successfully</p>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="bg-gray-700 rounded-lg p-4">
                <h4 className="text-sm font-medium text-gray-300 mb-2">Instructions</h4>
                <ul className="text-sm text-gray-400 space-y-1">
                  <li>• Read the question carefully</li>
                  <li>• Select the most appropriate answer</li>
                  <li>• {isCurrentQuestionSubmitted ? 'This question is already submitted' : 'Click "Submit Answer" to proceed'}</li>
                  <li>• Once submitted, answers cannot be changed</li>
                  <li>• Results will be shown after evaluation</li>
                </ul>
              </div>

              <div className="bg-gray-700 rounded-lg p-4">
                <h4 className="text-sm font-medium text-gray-300 mb-2">Progress</h4>
                <div className="w-full bg-gray-600 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${(submittedQuestions.size / questions.length) * 100}%` }}
                  ></div>
                </div>
                <p className="text-xs text-gray-400 mt-2">
                  {submittedQuestions.size} / {questions.length} submitted
                </p>
              </div>

              <div className="bg-yellow-900 bg-opacity-30 border border-yellow-600 rounded-lg p-4">
                <h4 className="text-sm font-medium text-yellow-400 mb-2">⚠️ Security Notice</h4>
                <ul className="text-xs text-yellow-200 space-y-1">
                  <li>• Stay in fullscreen mode</li>
                  <li>• Don't switch tabs or apps</li>
                  <li>• Copy-paste is disabled</li>
                  <li>• Violations: {violations}/{MAX_VIOLATIONS}</li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Footer */}
      <div className="bg-gray-800 border-t border-gray-700 px-6 py-4">
        <div className="flex justify-between items-center">
          <div className="flex space-x-4">
            {questions.map((question, index) => (
              <button
                key={index}
                onClick={() => setCurrentQuestionIndex(index)}
                className={`w-8 h-8 rounded-full text-sm font-medium transition-colors ${
                  index === currentQuestionIndex
                    ? 'bg-blue-600 text-white'
                    : submittedQuestions.has(question.id)
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-600 text-gray-300 hover:bg-gray-500'
                }`}
              >
                {index + 1}
              </button>
            ))}
          </div>
          
          <div className="text-sm text-gray-400">
            {currentQuestion.type === 'mcq' 
              ? `MCQ Question ${currentQuestionIndex + 1}`
              : `Coding Challenge ${currentQuestionIndex + 1}`
            }
            {isCurrentQuestionSubmitted && ' - Submitted'}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InterviewInterface;