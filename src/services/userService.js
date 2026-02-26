import { hashSecret, verifySecretHash } from "../auth/secretHash.js";

export function createUserService({ userStore }) {
  return {
    async authenticateUser(username, password) {
      const user = await userStore.findByUsername(username, {
        includeInactive: false,
        includeSensitive: true,
      });

      if (!user) {
        return null;
      }

      if (!verifySecretHash(password, user.passwordHash)) {
        return null;
      }

      const { passwordHash, usernameNormalized, ...safeUser } = user;
      return safeUser;
    },
    async getUserById(userId, { includeInactive = false } = {}) {
      return userStore.findById(userId, { includeInactive, includeSensitive: false });
    },
    async listUsers() {
      return userStore.listUsers({ includeInactive: true, includeSensitive: false });
    },
    async createUser({ username, password, role = "user", active = true }) {
      if (!password || String(password).length < 8) {
        throw new Error("Password must be at least 8 characters");
      }

      return userStore.createUser({
        username,
        passwordHash: hashSecret(password),
        role,
        active,
      });
    },
  };
}
