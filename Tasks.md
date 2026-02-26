1. refactor the project to use express js folder structure and best practices
 ├── 📁 src  
 │   ├── 📁 config          # Configuration files (e.g., database, environment variables)  
 │   ├── 📁 controllers     # Business logic (handles requests/responses)  
 │   ├── 📁 models          # Database models & schemas  
 │   ├── 📁 routes          # API route definitions  
 │   ├── 📁 middlewares     # Custom middleware (authentication, logging, error handling)  
 │   ├── 📁 services        # Business logic or external API interactions  
 │   ├── 📁 utils           # Helper functions and utilities  
 │   ├── app.js            # Express app setup  
 │   └── server.js         # Server initialization  
 ├── .env                  # Environment variables  
 ├── .gitignore            # Files to ignore in version control  
 ├── package.json          # Dependencies and scripts  
 ├── README.md             # Project documentation  

2. Add support for database instead of json based, use prisma 

3. Use https://github.com/node-oauth/node-oauth2-server
https://www.npmjs.com/package/@node-oauth/express-oauth-server
Instead of our custom logic

4. Configure clients for chatgpt mcp, claude mcp, gpt actions

5. migrate to typescript

6. use express rate limit

7. add a proper html based page support with ejs 