export interface IUser {
  id: string;
  _id?: string;
  name: string;
  email: string;
  password?: string;
  role: "user" | "admin" | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}
