import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { oneTimeLoginPlugin } from "@/features/auth/one-time-login-plugin";

const adminPlugin = admin();

export const authOptions = {
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
  },
  // The CRM manages users through its own authorization and soft-deletion rules.
  disabledPaths: [
    ...Object.values(adminPlugin.endpoints).map((endpoint) => endpoint.path),
    // Email changes go through My Profile, which verifies the current password.
    "/change-email",
    "/send-verification-email",
    "/verify-email",
  ],
  plugins: [adminPlugin, oneTimeLoginPlugin(), nextCookies()],
};
