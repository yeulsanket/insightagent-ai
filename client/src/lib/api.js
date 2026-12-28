import axios from 'axios';
const baseURL = import.meta.env.VITE_API_URL || '/api';
export const api = axios.create({
    baseURL,
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
});
let isRefreshing = false;
let failedQueue = [];
function processQueue(error) {
    for (const promise of failedQueue) {
        if (error) {
            promise.reject(error);
        }
        else {
            promise.resolve();
        }
    }
    failedQueue = [];
}
const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];
api.interceptors.response.use((response) => response, async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';
    const shouldSkip = SKIP_REFRESH_PATHS.some((path) => url.includes(path));
    if (status === 401 && originalRequest && !originalRequest._retry && !shouldSkip) {
        if (isRefreshing) {
            return new Promise((resolve, reject) => {
                failedQueue.push({ resolve, reject });
            }).then(() => api(originalRequest));
        }
        originalRequest._retry = true;
        isRefreshing = true;
        try {
            await api.post('/auth/refresh');
            processQueue(null);
            return api(originalRequest);
        }
        catch (refreshError) {
            processQueue(refreshError);
            return Promise.reject(refreshError);
        }
        finally {
            isRefreshing = false;
        }
    }
    return Promise.reject(error);
});
export function extractApiError(error) {
    if (axios.isAxiosError(error)) {
        const payload = error.response?.data;
        if (payload?.error?.message) {
            return {
                message: payload.error.message,
                details: payload.error.details || [],
            };
        }
        if (error.code === 'ERR_NETWORK') {
            return {
                message: 'Cannot reach backend API. Make sure the server is running on port 5000.',
                details: [],
            };
        }
    }
    return {
        message: error instanceof Error ? error.message : 'An unexpected error occurred.',
        details: [],
    };
}
