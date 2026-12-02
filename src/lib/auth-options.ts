import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";

const adminPlugin = admin();

export const authOptions = {
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 8,
  },
  // The CRM manages users through its own authorization and soft-deletion rules.
  disabledPaths: Object.values(adminPlugin.endpoints).map((endpoint) => endpoint.path),
  plugins: [adminPlugin, nextCookies()],
};
