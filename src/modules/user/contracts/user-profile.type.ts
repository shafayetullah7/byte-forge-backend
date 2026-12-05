/** User profile returned through the user module's application boundary. */
export type UserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  email: string | null;
  avatar: string | null;
  emailVerifiedAt: Date | null;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};
