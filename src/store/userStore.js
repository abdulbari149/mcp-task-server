import { z } from "zod";

const roleSchema = z.enum(["admin", "user"]);

function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

function toSafeUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function toSensitiveUser(user) {
  return {
    ...toSafeUser(user),
    usernameNormalized: user.usernameNormalized,
    passwordHash: user.passwordHash,
  };
}

export function createUserStore(options = {}) {
  const { prisma } = options;
  if (!prisma) {
    throw new Error("createUserStore requires prisma");
  }

  return {
    normalizeUsername,
    async init() {},
    async listUsers({ includeInactive = true, includeSensitive = false } = {}) {
      const users = await prisma.user.findMany({
        where: includeInactive ? undefined : { active: true },
        orderBy: { createdAt: "desc" },
      });

      return users.map((user) => (includeSensitive ? toSensitiveUser(user) : toSafeUser(user)));
    },
    async findById(userId, { includeInactive = false, includeSensitive = false } = {}) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        return null;
      }
      if (!includeInactive && !user.active) {
        return null;
      }
      return includeSensitive ? toSensitiveUser(user) : toSafeUser(user);
    },
    async findByUsername(username, { includeInactive = false, includeSensitive = false } = {}) {
      const usernameNormalized = normalizeUsername(username);
      if (!usernameNormalized) {
        return null;
      }

      const user = await prisma.user.findUnique({
        where: { usernameNormalized },
      });

      if (!user) {
        return null;
      }
      if (!includeInactive && !user.active) {
        return null;
      }

      return includeSensitive ? toSensitiveUser(user) : toSafeUser(user);
    },
    async createUser({ username, passwordHash, role = "user", active = true }) {
      const parsedRole = roleSchema.parse(role);
      const trimmedUsername = String(username || "").trim();
      const usernameNormalized = normalizeUsername(trimmedUsername);
      if (!usernameNormalized) {
        throw new Error("Username is required");
      }
      if (!passwordHash) {
        throw new Error("passwordHash is required");
      }

      try {
        const user = await prisma.user.create({
          data: {
            username: trimmedUsername,
            usernameNormalized,
            passwordHash,
            role: parsedRole,
            active: Boolean(active),
          },
        });
        return toSafeUser(user);
      } catch (error) {
        if (error?.code === "P2002") {
          throw new Error("Username already exists");
        }
        throw error;
      }
    },
    async updateUser(userId, patch = {}) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        return null;
      }

      const data = {};

      if (patch.username !== undefined) {
        const username = String(patch.username || "").trim();
        const usernameNormalized = normalizeUsername(username);
        if (!usernameNormalized) {
          throw new Error("Username is required");
        }
        data.username = username;
        data.usernameNormalized = usernameNormalized;
      }

      if (patch.passwordHash !== undefined) {
        if (!patch.passwordHash) {
          throw new Error("passwordHash is required");
        }
        data.passwordHash = patch.passwordHash;
      }

      if (patch.role !== undefined) {
        data.role = roleSchema.parse(patch.role);
      }

      if (patch.active !== undefined) {
        data.active = Boolean(patch.active);
      }

      try {
        const updated = await prisma.user.update({
          where: { id: userId },
          data,
        });
        return toSafeUser(updated);
      } catch (error) {
        if (error?.code === "P2002") {
          throw new Error("Username already exists");
        }
        throw error;
      }
    },
  };
}
