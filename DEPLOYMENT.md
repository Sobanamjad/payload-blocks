# Deployment Guide

## Environment Setup

This project supports multiple environments: Development, Staging, and Production.

### Environment Files

- `.env` - Local development (not committed to git)
- `.env.staging` - Staging environment (not committed to git)
- `.env.production` - Production environment (not committed to git)
- `.env.example` - Template file (committed to git)

### Setup Steps

1. **Copy the example file:**
   ```bash
   cp .env.example .env
   ```

2. **Edit .env with your local values:**
   ```bash
   DATABASE_URL=postgresql://user:password@localhost:5432/blocks
   PAYLOAD_SECRET=your-secret-key-here
   NODE_ENV=development
   ```

3. **Generate PAYLOAD_SECRET:**
   ```bash
   # Mac/Linux
   openssl rand -base64 32

   # Node.js
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

## Available Scripts

### Development
```bash
pnpm run dev              # Start development server
pnpm run dev:staging     # Start staging server locally
pnpm run dev:production  # Start production server locally
```

### Cache Management
```bash
pnpm run clean           # Clear .next cache
pnpm run clean:dev       # Clear cache and start dev
pnpm run clean:staging   # Clear cache and start staging
pnpm run clean:production # Clear cache and start production
```

**Important:** Always clear cache when switching between branches to prevent build errors.

### Build
```bash
pnpm run build           # Build for production
pnpm run build:staging    # Build for staging
pnpm run build:production # Build for production
```

### Start Production Server
```bash
pnpm run start           # Start production server
pnpm run start:staging   # Start staging server
pnpm run start:production # Start production server
```

### Type Generation
```bash
pnpm run generate:types  # Generate TypeScript types after schema changes
```

## Git Workflow

### Branch Strategy
```
production     ← Production (deployed to production)
  └── staging  ← Staging (deployed to staging)
      └── feature/*  ← New features
```

### Deployment Workflow

1. **Create feature branch:**
   ```bash
   git checkout -b feature/add-products-collection
   ```

2. **Make changes (add collections, update schema):**
   ```bash
   # Add new collection
   # Update payload.config.ts
   # Generate types
   pnpm run generate:types
   ```

3. **Commit and push:**
   ```bash
   git add .
   git commit -m "feat: add Products collection"
   git push origin feature/add-products-collection
   ```

4. **Merge to staging:**
   ```bash
   git checkout staging
   git merge feature/add-products-collection
   git push origin staging
   ```
   - Staging server automatically deploys
   - Payload auto-creates tables in staging database
   - Test in staging admin panel

5. **Merge to production:**
   ```bash
   git checkout production
   git merge staging
   git push origin production
   ```
   - Production server automatically deploys
   - Payload auto-creates tables in production database
   - Same schema automatically synced

## Database Setup

### Staging Database
```bash
# Create staging database
createdb blocks_staging

# Update .env.staging with staging DB connection
DATABASE_URL=postgresql://user:password@localhost:5432/blocks_staging
```

### Production Database
```bash
# Create production database
createdb blocks_production

# Update .env.production with production DB connection
DATABASE_URL=postgresql://user:password@prod-host:5432/blocks_production
```

## Schema Synchronization

**Important:** Payload CMS schema is code-based. No manual migrations needed!

- When you add/update collections in code, Payload automatically syncs database schema
- Same code in all environments = same database schema
- Just deploy the code, Payload handles the rest

### Example: Adding New Collection

1. Create `src/collections/Products.ts`
2. Import in `src/payload.config.ts`
3. Generate types: `pnpm run generate:types`
4. Deploy to staging → Payload creates `products` table
5. Deploy to production → Payload creates `products` table
6. Done! Same schema in both environments

## Deployment Platforms

### Vercel (Recommended)
1. Create separate projects: `blocks-staging` and `blocks-production`
2. Connect to GitHub repository
3. Set environment variables in project settings
4. Configure branch deployment:
   - `staging` → staging project
   - `production` → production project

### Railway
1. Create two projects: staging and production
2. Add PostgreSQL database to each
3. Set environment variables
4. Connect GitHub with branch filters

### DigitalOcean App Platform
1. Create two apps: staging and production
2. Add PostgreSQL database
3. Configure environment variables
4. Set up branch-based deployment

## Security Notes

- Never commit `.env`, `.env.staging`, or `.env.production` files
- Use different `PAYLOAD_SECRET` for each environment
- Use strong database passwords
- Enable SSL for production database connections
- Regular database backups

## Troubleshooting

### Database Connection Error
```bash
# Check if database exists
psql -U user -d postgres -c "\l"

# Create database if needed
createdb blocks
```

### Type Errors After Schema Changes
```bash
# Regenerate types
pnpm run generate:types
```

### Port Already in Use
```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill -9
```
