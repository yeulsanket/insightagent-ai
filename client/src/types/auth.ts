export interface User {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface HealthData {
  service: string;
  phase: number;
  status: 'healthy' | 'degraded';
  database: 'connected' | 'disconnected' | 'connecting' | 'disconnecting' | 'unknown';
  aiProviderConfigured: boolean;
  uptimeSeconds: number;
  timestamp: string;
}
