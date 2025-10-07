import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const CreateInterview = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState([]);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    candidateIds: []
  });
  const [rounds, setRounds] = useState([]);
  const [showAddRound, setShowAddRound] = useState(false);
  const [newRound, setNewRound] = useState({
    name: '',
    type: 'mcq',
    duration: 30,
    description: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      navigate('/login');
      return;
    }
    
    fetchCandidates();
  }, [navigate]);

  const fetchCandidates = async () => {
    try {
      const response = await axios.get('/api/company/candidates');
      setCandidates(response.data || []);
    } catch (error) {
      console.error('Error fetching candidates:', error);
      if (error.response?.status === 403) {
        setError('Access denied');
        navigate('/login');
      }
    }
  };

  const handleAddRound = () => {
    if (!newRound.name.trim()) {
      alert('Please enter a round name');
      return;
    }
    
    if (newRound.duration < 5 || newRound.duration > 180) {
      alert('Duration must be between 5 and 180 minutes');
      return;
    }
    
    const roundId = `round-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    setRounds([...rounds, { ...newRound, id: roundId }]);
    setNewRound({ name: '', type: 'mcq', duration: 30, description: '' });
    setShowAddRound(false);
  };

  const handleRemoveRound = (roundId) => {
    setRounds(rounds.filter(round => round.id !== roundId));
  };

  const handleCandidateToggle = (candidateId) => {
    const updatedCandidates = formData.candidateIds.includes(candidateId)
      ? formData.candidateIds.filter(id => id !== candidateId)
      : [...formData.candidateIds, candidateId];
    
    setFormData({ ...formData, candidateIds: updatedCandidates });
  };

  const handleSelectAllCandidates = () => {
    if (formData.candidateIds.length === candidates.length) {
      setFormData({ ...formData, candidateIds: [] });
    } else {
      setFormData({ ...formData, candidateIds: candidates.map(c => c.id) });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.title.trim()) {
      setError('Interview title is required');
      return;
    }
    
    if (rounds.length === 0) {
      setError('Please add at least one round');
      return;
    }
    
    if (formData.candidateIds.length === 0) {
      setError('Please select at least one candidate');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await axios.post('/api/company/create-interview', {
        title: formData.title.trim(),
        description: formData.description.trim(),
        candidateIds: formData.candidateIds,
        rounds
      });
      navigate('/company');
    } catch (error) {
      console.error('Error creating interview:', error);
      setError(error.response?.data?.error || 'Failed to create interview');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Create Interview</h1>
              <p className="text-gray-600">Set up a new interview process</p>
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
        <form onSubmit={handleSubmit} className="space-y-8">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {/* Basic Information */}
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Interview Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Interview Title *
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({...formData, title: e.target.value})}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Frontend Developer Interview"
                />
              </div>
              
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Describe the interview process..."
                />
              </div>
            </div>
          </div>

          {/* Rounds Section */}
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Interview Rounds</h3>
              <button
                type="button"
                onClick={() => setShowAddRound(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Add Round
              </button>
            </div>

            {rounds.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <svg className="w-12 h-12 mx-auto mb-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                <p className="mb-2">No rounds added yet</p>
                <p className="text-sm text-gray-400">Add your first round to get started</p>
              </div>
            ) : (
              <div className="space-y-4">
                {rounds.map((round, index) => (
                  <div key={round.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <h4 className="font-medium text-gray-900">Round {index + 1}: {round.name}</h4>
                        {round.description && (
                          <p className="text-sm text-gray-600 mt-1">{round.description}</p>
                        )}
                        <div className="flex items-center mt-2 space-x-4">
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            round.type === 'mcq' 
                              ? 'bg-blue-100 text-blue-800' 
                              : 'bg-green-100 text-green-800'
                          }`}>
                            {round.type.toUpperCase()}
                          </span>
                          <span className="text-sm text-gray-500">{round.duration} minutes</span>
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          type="button"
                          onClick={() => handleRemoveRound(round.id)}
                          className="px-3 py-1 text-sm bg-red-100 text-red-700 hover:bg-red-200 rounded-lg transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Candidate Selection */}
          <div className="bg-white p-6 rounded-xl shadow-sm border">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Select Candidates</h3>
              {candidates.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllCandidates}
                  className="text-sm text-blue-600 hover:text-blue-700"
                >
                  {formData.candidateIds.length === candidates.length ? 'Deselect All' : 'Select All'}
                </button>
              )}
            </div>
            
            {candidates.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p className="mb-2">No candidates available</p>
                <p className="text-sm text-gray-400 mb-4">Please add candidates first</p>
                <button
                  type="button"
                  onClick={() => navigate('/company')}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Go to Dashboard
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-96 overflow-y-auto">
                  {candidates.map((candidate) => (
                    <div key={candidate.id} className="flex items-center">
                      <input
                        type="checkbox"
                        id={`candidate-${candidate.id}`}
                        checked={formData.candidateIds.includes(candidate.id)}
                        onChange={() => handleCandidateToggle(candidate.id)}
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <label htmlFor={`candidate-${candidate.id}`} className="ml-3 block text-sm text-gray-900 cursor-pointer">
                        {candidate.name} ({candidate.email})
                      </label>
                    </div>
                  ))}
                </div>
                {formData.candidateIds.length > 0 && (
                  <p className="mt-3 text-sm text-gray-600">
                    {formData.candidateIds.length} candidate{formData.candidateIds.length !== 1 ? 's' : ''} selected
                  </p>
                )}
              </>
            )}
          </div>

          {/* Submit Button */}
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => navigate('/company')}
              className="px-6 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || rounds.length === 0 || formData.candidateIds.length === 0}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Creating...' : 'Create Interview'}
            </button>
          </div>
        </form>
      </main>

      {/* Add Round Modal */}
      {showAddRound && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-semibold text-gray-900">Add Interview Round</h3>
              <button
                onClick={() => {
                  setShowAddRound(false);
                  setNewRound({ name: '', type: 'mcq', duration: 30, description: '' });
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Round Name *
                </label>
                <input
                  type="text"
                  value={newRound.name}
                  onChange={(e) => setNewRound({...newRound, name: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Technical Assessment"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Round Type *
                </label>
                <select
                  value={newRound.type}
                  onChange={(e) => setNewRound({...newRound, type: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="mcq">Multiple Choice Questions</option>
                  <option value="coding">Coding Challenge</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Duration (minutes) *
                </label>
                <input
                  type="number"
                  min="5"
                  max="180"
                  value={newRound.duration}
                  onChange={(e) => setNewRound({...newRound, duration: parseInt(e.target.value) || 30})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={newRound.description}
                  onChange={(e) => setNewRound({...newRound, description: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Describe this round..."
                />
              </div>

              <div className="flex space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddRound(false);
                    setNewRound({ name: '', type: 'mcq', duration: 30, description: '' });
                  }}
                  className="flex-1 px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddRound}
                  disabled={!newRound.name.trim()}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  Add Round
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreateInterview;