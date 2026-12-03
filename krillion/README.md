# Krillion Crew
1. Push this folder to a GitHub repo and import it in Vercel (framework preset: Other).
2. In Vercel, Storage tab: add an Upstash Redis (Marketplace) and connect it to the project.
3. Settings > Environment Variables: add ANTHROPIC_API_KEY (and optionally AI_MODEL).
4. Deploy. Share the URL; players sign up with a name and PIN, host a lobby, and share the 4-letter code.
CLI alternative: `npm i -g vercel && vercel --prod` inside this folder.
