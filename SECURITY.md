# Security Policy

## Supported deployment

Security reports should identify the affected BioQuery deployment or repository revision. The public demo is available at https://bio-query-nine.vercel.app/.

## Reporting a vulnerability

Please do not publish exploit details, credentials, personal data, or proof-of-concept attacks in a public issue.

Report suspected vulnerabilities privately to the project maintainer at **shriyasharma.ina@gmail.com**. Include:

- The affected URL, API route, or source file.
- The impact and realistic attack scenario.
- Minimal reproduction steps that do not access other users' data or disrupt the service.
- Any suggested mitigation, if known.

Do not test against other users' accounts, attempt data extraction, perform denial-of-service testing, or access data that is not yours.

## Scope

The project includes a React/Vite frontend, Supabase authentication and database policies, and a Python/FastAPI backend. Reports involving authentication, authorization, row-level security, exposed credentials, unsafe file handling, injection, cross-site scripting, and resource exhaustion are in scope.

## Response

The maintainer will acknowledge reports as soon as reasonably possible, investigate, and coordinate a fix before public disclosure. This project does not currently promise a formal response-time SLA or bug-bounty payment.
