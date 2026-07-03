export type UserRole = 'admin' | 'user';

/** User shape exposed to the client — never includes the password hash. */
export interface PublicUser {
  id: string;
  username: string;
  email: string;
  role: UserRole;
}

export interface SignupRequest {
  username: string;
  email: string;
  password: string;
}

export interface SigninRequest {
  /** Username or email. */
  login: string;
  password: string;
}

export interface AuthResponse {
  user: PublicUser;
}
