# 🎮 GameVault Tracker

A modern web application for tracking your video game collection, built with React, TypeScript, and Azure Table Storage.

## 🎯 Multi-Instance Deployment Support

**NEW**: This application now supports multiple isolated instances! Each deployment can have its own:
- ✅ Dedicated Azure resource group
- ✅ Unique instance identifier
- ✅ Independent data storage
- ✅ Ability to redeploy to existing instances

Perfect for:
- Multiple environments (dev, staging, production)
- Team member isolation
- Feature testing
- Customer demos
- A/B testing

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed multi-instance deployment instructions.

## Features

- 📚 **Collection Management**: Track games you own and games on your wishlist
- 🎮 **Hardware Collection**: Track owned consoles and accessories by platform, including quantities, prices, image URLs and notes
- 🎯 **Priority System**: Mark high-priority games you want to acquire
- 💰 **Price Tracking**: Set target prices and track actual purchase prices
- 🏷️ **Categories**: Organize games by platform (PlayStation, PC, etc.)
- 📊 **Filtering**: Filter by platform, ownership status, and priority
- 🔍 **Search**: Quickly find games in your collection
- 🖼️ **Wall view**: Browse covers as a wall grouped by platform, with wishlist titles greyed out; selecting a cover shows its details, Edit and Delete; select it again, press Escape or use Close to hide them. Covers on a shelf share one height and original PlayStation covers stay square and PC titles use a DVD-case shape, preferring Steam portrait box art. Games and Hardware each have their own setting under **Collection Views** in the collection menu: Grid only, Wall only, or both with a toggle. Hardware starts on Grid only. Choices are remembered in this browser, and the Wall follows the selected theme and light or dark mode.
- 📤 **Import/Export**: Backup and restore your game collection
- ☁️ **Cloud Storage**: Data stored in Azure Table Storage for access anywhere
- 🔑 **Microsoft Sign-in**: Sign in with a Microsoft account using Azure Static Web Apps

Hardware is stored separately from games in the existing Azure games table.
Use **Export Hardware** in the header menu to download all hardware as CSV, and
choose hardware under **Import CSV** to add records from that format. Hardware
imports create new records and may create duplicates. **Download Template** offers
separate game and hardware formats. Game CSVs do not include hardware.

Game covers use title matching for PlayStation, PS2, PS3, PSP, Xbox, Xbox One,
Wii, Switch and PC where catalog data is available. If an inferred image is unavailable,
the app tries the game serial (where supported), then its explicit cover URL,
then a placeholder. For PS1 games, the serial-based cover is tried first, followed
by a title match that prefers PAL-region releases. Catalogs and images are fetched from third-party sources;
the first lookup for a platform may download a catalog.

### Microsoft sign-in

The account control uses the preconfigured Microsoft Entra ID provider in Azure
Static Web Apps, which is available on the Free plan. No app registration,
client secret, or paid identity feature is required. Access to the website
requires the `member` role, assigned through an invitation:

1. Deploy the app, then open its Static Web App resource in Azure Portal.
2. Under **Settings > Role Management**, select **Invite**. Choose Microsoft
   Entra ID, enter the person's Microsoft account email, select the deployed
   site's domain, and enter `member` as the role. Generate the link.
3. Send the link to the person, or open it yourself for your own invitation.
   The recipient must accept it while signed in with the invited account.
   Repeat for each person. The Free plan allows 25 invited users with custom
   roles per Static Web App.
4. Open the deployed site. Visitors without the role see a page with sign-in
   and invitation instructions. Use **Sign out** in the header to end a session.

Invitations expire (up to seven days); role assignments remain until removed
under **Role Management**. The preconfigured provider accepts any Microsoft
account for sign-in, but only invited members can access the website. Each PR
uses its own Static Web App resource and default hostname, so create its
invitations in that resource and select its default domain.

Local Vite and preview servers do not enforce these rules or provide the
`/.auth` endpoints. Use the [Static Web Apps CLI auth emulator](https://learn.microsoft.com/azure/static-web-apps/local-development#authorization-and-authentication-emulation)
and add the `member` role to the mock identity, or test a deployed Static Web App.

Use the direct `azurestaticapps.net` hostname for the Free-plan sign-in flow.
Microsoft's [manual Front Door integration](https://learn.microsoft.com/azure/static-web-apps/front-door-manual)
requires Static Web Apps Standard; the optional existing Front Door deployment
is not covered by this Free-plan sign-in setup. Other Azure resources may incur
charges independently of Static Web Apps authentication.

**Important:** Website access control does not partition or independently protect
collection data. The browser receives a shared storage SAS token (or account key), and
anyone with that credential can access the shared tables independently of
sign-in, including after their website access is revoked. Do not use this
deployment for private data. Protecting data requires server-side authorization
and removing storage credentials from the browser.

## Technology Stack

- **Frontend**: React 18 + TypeScript + Vite
- **UI Components**: Radix UI + Tailwind CSS
- **Storage**: Azure Table Storage (REST API)
- **Icons**: Phosphor Icons
- **Hosting**: Azure Static Web Apps

## Getting Started

### Prerequisites

- Node.js 20 or higher
- Azure Storage Account (see [Azure Setup Guide](./AZURE_SETUP.md))

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/gamevault-tracker-azure.git
   cd gamevault-tracker-azure
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up Azure Table Storage:
   - Follow the comprehensive [Azure Setup Guide](./AZURE_SETUP.md)
   - Create a Storage Account and tables
   - Configure CORS settings
   - Generate a SAS token

4. Configure environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your Azure credentials
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```

6. Open your browser to `http://localhost:5173`

## Azure Migration

This application was originally built with GitHub Spark and has been migrated to use Azure Table Storage for persistent cloud storage.

### Key Changes

- ✅ Removed dependency on GitHub Spark's key-value storage
- ✅ Implemented Azure Table Storage REST API client
- ✅ Created custom React hooks for Azure storage operations
- ✅ Configured environment-based setup
- ✅ Added comprehensive CORS support

For detailed migration information, see [AZURE_SETUP.md](./AZURE_SETUP.md).

## Configuration

Environment variables (`.env`):

```env
VITE_AZURE_STORAGE_ACCOUNT_NAME=your-storage-account-name
VITE_AZURE_STORAGE_SAS_TOKEN=your-sas-token
VITE_AZURE_GAMES_TABLE_NAME=games
VITE_AZURE_CATEGORIES_TABLE_NAME=categories
```

See [.env.example](./.env.example) for a template.

## Project Structure

```
src/
├── components/          # React components
│   ├── ui/             # Reusable UI components (Radix UI)
│   ├── GameCard.tsx    # Game display card
│   ├── GameDialog.tsx  # Add/edit game modal
│   └── ...
├── hooks/              # Custom React hooks
│   └── use-azure-table.ts  # Azure Table Storage hooks
├── lib/                # Utility libraries
│   ├── azure-storage.ts    # Azure REST API client
│   ├── azure-config.ts     # Configuration management
│   ├── types.ts            # TypeScript types
│   └── utils.ts
└── App.tsx             # Main application component
```

## Development

### Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

### Code Style

- TypeScript for type safety
- ESLint for code quality
- Tailwind CSS for styling
- React hooks for state management

## Deployment

### Deploy Production

Push to main to deploy to the existing production instance in
`rg-gamevault-49d433f9` at https://orange-coast-09e840503.8.azurestaticapps.net:

```bash
git add .
git commit -m "Deploy changes"
git push origin main
```

The workflow will automatically:
1. Verify the pinned production app, storage account and tables
2. Build and deploy the application without recreating production infrastructure

### Redeploy to Existing Instance

Via GitHub Actions UI:
1. Go to **Actions** tab
2. Select the active **Instance deployment** workflow
3. Click **Run workflow**
4. Enter your instance ID (e.g., `abc12345`)
5. Select `dev` or `staging` (production is pinned to instance `49d433f9`)
6. Click **Run workflow**

### Multi-Instance Management

**View all instances**:
```bash
az group list --query "[?starts_with(name, 'rg-gamevault-')]" --output table
```

**Delete a non-production instance** (never delete `rg-gamevault-49d433f9`):
```bash
az group delete --name "rg-gamevault-{instanceId}" --yes
```

**Find your instance ID**:
- Check deployment logs in GitHub Actions
- Look at resource group tags in Azure Portal
- Use: `az group show --name rg-gamevault-{id} --query tags.instanceId`

For complete deployment documentation, see [DEPLOYMENT.md](./DEPLOYMENT.md).

### Azure Static Web Apps

This application is configured for deployment to Azure Static Web Apps:

1. Push to GitHub repository
2. GitHub Actions automatically builds and deploys
3. Configure environment variables in Azure Portal

See `.github/workflows/azure-static-web-apps-*.yml` for CI/CD configuration.

### Manual Deployment

```bash
npm run build
# Deploy the dist/ folder to your hosting service
```

## Security

- 🔒 SAS tokens for secure Azure access
- 🔒 HTTPS-only connections
- 🔒 Environment-based configuration
- 🔒 No credentials in source code

**Important**: Never commit `.env` files to version control!

## Troubleshooting

Common issues and solutions are documented in the [Azure Setup Guide](./AZURE_SETUP.md#troubleshooting).

Quick checks:
- ✅ Azure tables created (`games` and `categories`)
- ✅ CORS configured correctly
- ✅ SAS token valid and not expired
- ✅ Environment variables set correctly

## Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- Built with [GitHub Spark](https://githubnext.com/projects/spark) (originally)
- Migrated to Azure Table Storage for production use
- UI components from [Radix UI](https://www.radix-ui.com/)
- Icons from [Phosphor Icons](https://phosphoricons.com/)

## Support

For issues and questions:
- 📖 Check the [Azure Setup Guide](./AZURE_SETUP.md)
- 🐛 Open an issue on GitHub
- 📧 Contact the maintainers

---

Made with ❤️ and ☕
