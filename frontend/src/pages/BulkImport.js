import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const BulkImport = () => {
  useEffect(() => {
  const token = localStorage.getItem('token');
  if (token) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    navigate('/login');
    return;
  }
  // ... rest of the code
}, [navigate]);
  const navigate = useNavigate();
  const [csvData, setCsvData] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(1); // 1: Input, 2: Preview, 3: Results

  const sampleCSV = `name,email,password
John Doe,john.doe@example.com,password123
Jane Smith,jane.smith@example.com,password456
Mike Johnson,mike.johnson@example.com,password789`;

  const parseCsvData = () => {
    if (!csvData.trim()) {
      setError('Please enter CSV data');
      return;
    }

    try {
      const lines = csvData.trim().split('\n');
      const headers = lines[0].split(',').map(h => h.trim());
      
      // Validate headers
      const requiredHeaders = ['name', 'email', 'password'];
      const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
      
      if (missingHeaders.length > 0) {
        setError(`Missing required headers: ${missingHeaders.join(', ')}`);
        return;
      }

      const parsedCandidates = [];
      const errors = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim());
        
        if (values.length !== headers.length) {
          errors.push(`Row ${i + 1}: Invalid number of columns`);
          continue;
        }

        const candidate = {};
        headers.forEach((header, index) => {
          candidate[header] = values[index];
        });

        // Validate required fields
        if (!candidate.name || !candidate.email || !candidate.password) {
          errors.push(`Row ${i + 1}: Missing required fields`);
          continue;
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(candidate.email)) {
          errors.push(`Row ${i + 1}: Invalid email format`);
          continue;
        }

        parsedCandidates.push({
          ...candidate,
          rowNumber: i + 1
        });
      }

      if (errors.length > 0) {
        setError(`Validation errors:\n${errors.join('\n')}`);
        return;
      }

      setCandidates(parsedCandidates);
      setError('');
      setStep(2);
    } catch (error) {
      setError('Failed to parse CSV data. Please check the format.');
    }
  };

  const handleBulkCreate = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/company/bulk-create-candidates', {
        candidates: candidates
      });
      
      setResults(response.data);
      setStep(3);
    } catch (error) {
      setError(error.response?.data?.error || 'Failed to create candidates');
    } finally {
      setLoading(false);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([sampleCSV], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'candidate_template.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Bulk Import Candidates</h1>
              <p className="text-gray-600">Import multiple candidates using CSV format</p>
            </div>
            <button
              onClick={() => navigate('/company')}
              className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Step Indicator */}
        <div className="mb-8">
          <div className="flex items-center">
            {[1, 2, 3].map((stepNum, index) => (
              <React.Fragment key={stepNum}>
                <div className={`flex items-center justify-center w-8 h-8 rounded-full ${
                  step >= stepNum ? 'bg-blue-600 text-white' : 'bg-gray-300 text-gray-600'
                }`}>
                  {stepNum}
                </div>
                {index < 2 && (
                  <div className={`flex-1 h-1 mx-2 ${
                    step > stepNum ? 'bg-blue-600' : 'bg-gray-300'
                  }`}></div>
                )}
              </React.Fragment>
            ))}
          </div>
          <div className="flex justify-between mt-2 text-sm text-gray-600">
            <span>Input Data</span>
            <span>Preview</span>
            <span>Results</span>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg whitespace-pre-line">
            {error}
          </div>
        )}

        {/* Step 1: Input Data */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">CSV Format Instructions</h3>
              <div className="space-y-4">
                <p className="text-gray-600">
                  Upload candidate data in CSV format with the following required columns:
                </p>
                <ul className="list-disc list-inside text-gray-600 space-y-1">
                  <li><strong>name</strong> - Candidate's full name</li>
                  <li><strong>email</strong> - Candidate's email address (must be unique)</li>
                  <li><strong>password</strong> - Login password (minimum 6 characters)</li>
                </ul>
                
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="font-medium text-gray-900 mb-2">Sample CSV Format:</h4>
                  <pre className="text-sm text-gray-700 font-mono whitespace-pre">
                    {sampleCSV}
                  </pre>
                </div>
                
                <button
                  onClick={downloadTemplate}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Download Template
                </button>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Enter CSV Data</h3>
              <div className="space-y-4">
                <textarea
                  rows={10}
                  value={csvData}
                  onChange={(e) => setCsvData(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                  placeholder="Paste your CSV data here..."
                />
                
                <div className="flex justify-end space-x-4">
                  <button
                    onClick={() => setCsvData('')}
                    className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    Clear
                  </button>
                  <button
                    onClick={parseCsvData}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Parse & Preview
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Preview */}
        {step === 2 && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Preview Candidates ({candidates.length})
                </h3>
                <button
                  onClick={() => setStep(1)}
                  className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Edit Data
                </button>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="pb-3 text-gray-600 font-medium">#</th>
                      <th className="pb-3 text-gray-600 font-medium">Name</th>
                      <th className="pb-3 text-gray-600 font-medium">Email</th>
                      <th className="pb-3 text-gray-600 font-medium">Password</th>
                      <th className="pb-3 text-gray-600 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((candidate, index) => (
                      <tr key={index} className="border-b border-gray-100">
                        <td className="py-3 text-gray-600">{candidate.rowNumber}</td>
                        <td className="py-3 text-gray-900">{candidate.name}</td>
                        <td className="py-3 text-gray-600">{candidate.email}</td>
                        <td className="py-3 text-gray-600">{'•'.repeat(candidate.password.length)}</td>
                        <td className="py-3">
                          <span className="px-2 py-1 bg-green-100 text-green-800 rounded-full text-xs">
                            Ready
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              <div className="flex justify-end space-x-4 mt-6">
                <button
                  onClick={() => setStep(1)}
                  className="px-6 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Back
                </button>
                <button
                  onClick={handleBulkCreate}
                  disabled={loading}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {loading ? 'Creating Candidates...' : 'Create All Candidates'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Results */}
        {step === 3 && results && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Import Results</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="bg-green-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-green-600">{results.created}</div>
                  <p className="text-sm text-gray-600">Successfully Created</p>
                </div>
                <div className="bg-red-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-red-600">{results.errors?.length || 0}</div>
                  <p className="text-sm text-gray-600">Failed</p>
                </div>
                <div className="bg-blue-50 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-blue-600">{candidates.length}</div>
                  <p className="text-sm text-gray-600">Total Processed</p>
                </div>
              </div>

              {results.errors && results.errors.length > 0 && (
                <div className="mb-6">
                  <h4 className="font-medium text-gray-900 mb-2">Errors:</h4>
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <ul className="text-sm text-red-700 space-y-1">
                      {results.errors.map((error, index) => (
                        <li key={index} className="flex items-start">
                          <span className="text-red-500 mr-2">•</span>
                          {error}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <div className="text-center space-y-4">
                <p className="text-gray-600">{results.message}</p>
                <div className="flex justify-center space-x-4">
                  <button
                    onClick={() => {
                      setStep(1);
                      setCsvData('');
                      setCandidates([]);
                      setResults(null);
                      setError('');
                    }}
                    className="px-6 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  >
                    Import More
                  </button>
                  <button
                    onClick={() => navigate('/company')}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Go to Dashboard
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default BulkImport;