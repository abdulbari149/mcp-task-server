import { z } from "zod";

const adminLoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export function createAdminAuthController({ userService, auth }) {
  if (!userService || !auth) {
    throw new Error("createAdminAuthController requires userService and auth");
  }

  return {
    async login(req, res) {
      const parsed = adminLoginSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid login payload" });
      }

      const user = await userService.authenticateUser(parsed.data.username, parsed.data.password);
      if (!user) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      if (user.role !== "admin") {
        return res.status(403).json({ error: "Admin role required" });
      }

      const accessToken = auth.signForUser(user, { scope: "tasks:write" });

      return res.status(200).json({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 3600,
        scope: "tasks:write",
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
        },
      });
    },
  };
}
