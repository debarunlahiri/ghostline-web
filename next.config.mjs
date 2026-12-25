/** @type {import('next').NextConfig} */
const nextConfig = {
  // Stop `next dev` writing AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
