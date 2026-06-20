import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const stored = localStorage.getItem('intellmeet-auth');
  if (stored) {
    try {
      const { state } = JSON.parse(stored);
      if (state?.token) config.headers.Authorization = `Bearer ${state.token}`;
    } catch {}
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('intellmeet-auth');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// Auth
export const authAPI = {
  register: (data: { name: string; email: string; password: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
};

// Meetings — ✅ FIXED: create now sends title + purpose (not tags)
export const meetingsAPI = {
  create: (data: { title: string; purpose?: string }) =>
    api.post('/meetings/create', data),
  getById: (meetingId: string) => api.get(`/meetings/${meetingId}`),
  getUserMeetings: (userId: string) => api.get(`/meetings/user/${userId}`),
  end: (meetingId: string) => api.put(`/meetings/${meetingId}/end`),
  saveSummary: (meetingId: string, data: { summary: string; actionItems: string[] }) =>
    api.put(`/meetings/${meetingId}/summary`, data),
};

// AI
export const aiAPI = {
  generateSummary: (data: {
    meetingTitle?: string;
    duration?: number;
    participantCount?: number;
    chatMessages?: string[];
    transcript?: string;
  }) => api.post('/ai/summary', data),

  // Direct Gemini call (fallback if backend is down)
  generateSummaryDirect: async (data: { transcript: string; meetingTitle?: string }) => {
    const GEMINI_KEY = import.meta.env.VITE_GEMINI_API_KEY;
    if (!GEMINI_KEY) throw new Error('VITE_GEMINI_API_KEY not set');
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text:
            `Summarize this video call "${data.meetingTitle || 'Meeting'}":\n` +
            `- Key points\n- Decisions made\n- Action items\n\n${data.transcript}`
          }] }],
        }),
      }
    );
    const json = await res.json();
    return json.candidates?.[0]?.content?.parts?.[0]?.text || '';
  },
};

// Tasks
export const tasksAPI = {
  getAll: () => api.get('/tasks'),
  create: (data: Partial<{ title: string; description: string; status: string; priority: string; dueDate: string }>) =>
    api.post('/tasks', data),
  update: (id: string, data: Partial<{ title: string; status: string; priority: string }>) =>
    api.put(`/tasks/${id}`, data),
  delete: (id: string) => api.delete(`/tasks/${id}`),
};

export default api;