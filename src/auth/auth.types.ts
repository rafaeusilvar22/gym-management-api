export interface AuthUser {
  id: string;
  isPlatformAdmin: boolean;
}

export interface AccessTokenPayload {
  sub: string;
  adm: boolean;
}
