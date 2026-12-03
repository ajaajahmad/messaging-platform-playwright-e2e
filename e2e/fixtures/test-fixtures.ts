import { test as base, type APIRequestContext } from '@playwright/test';
import { CreatePushCampaignPage } from '../pages/app-push/create-push-campaign.page';
import { CreatePushIntegrationPage } from '../pages/app-push/create-push-integration.page';
import { PushCampaignsPage } from '../pages/app-push/push-campaigns.page';
import { PushConfigurationsPage } from '../pages/app-push/push-configurations.page';
import { AppHeader } from '../pages/components/app-header.component';
import { LogoutComponent } from '../pages/components/logout.component';
import { SideNav } from '../pages/components/side-nav.component';
import { DashboardPage } from '../pages/dashboard/dashboard.page';
import { ForgotPasswordPage } from '../pages/login/forgot-password.page';
import { LoginPage } from '../pages/login/login.page';
import {
  AdvancedReportPage,
  emailAdvanced,
  rcsAdvanced,
  smsAdvanced,
  truecallerAdvanced,
  whatsAppAdvanced,
} from '../pages/reports/advanced-report.page';
import {
  appPushSummary,
  emailSummary,
  rcsSummary,
  smsSummary,
  SummaryReportPage,
  truecallerSummary,
  whatsAppSummary,
} from '../pages/reports/summary-report.page';
import { PasswordSettingsPage } from '../pages/settings/password-settings.page';
import { CreateSenderIdPage } from '../pages/sms/create-sender-id.page';
import { CreateSmsCampaignPage } from '../pages/sms/create-sms-campaign.page';
import { CreateTemplatePage } from '../pages/sms/create-template.page';
import { SenderIdsPage } from '../pages/sms/sender-ids.page';
import { SmsCampaignsPage } from '../pages/sms/sms-campaigns.page';
import { TemplatesPage } from '../pages/sms/templates.page';
import {
  AccountMisPage,
  emailAccountMis,
  rcsAccountMis,
  smsAccountMis,
  truecallerAccountMis,
  whatsAppAccountMis,
} from '../pages/users/account-mis.page';
import { panelSession, readAccessToken, restoreSessionStorage } from '../utils/auth-state';
import { appConfig } from '../utils/config';

type AppFixtures = {
  useAuthenticatedSession: boolean;
  api: APIRequestContext;
  loginPage: LoginPage;
  forgotPasswordPage: ForgotPasswordPage;
  logoutComponent: LogoutComponent;
  appHeader: AppHeader;
  dashboardPage: DashboardPage;
  sideNav: SideNav;
  smsCampaignsPage: SmsCampaignsPage;
  createSmsCampaignPage: CreateSmsCampaignPage;
  senderIdsPage: SenderIdsPage;
  createSenderIdPage: CreateSenderIdPage;
  templatesPage: TemplatesPage;
  createTemplatePage: CreateTemplatePage;
  whatsAppSummaryPage: SummaryReportPage;
  smsSummaryPage: SummaryReportPage;
  whatsAppAdvancedPage: AdvancedReportPage;
  smsAdvancedPage: AdvancedReportPage;
  rcsSummaryPage: SummaryReportPage;
  rcsAdvancedPage: AdvancedReportPage;
  truecallerSummaryPage: SummaryReportPage;
  truecallerAdvancedPage: AdvancedReportPage;
  emailSummaryPage: SummaryReportPage;
  emailAdvancedPage: AdvancedReportPage;
  smsAccountMisPage: AccountMisPage;
  whatsAppAccountMisPage: AccountMisPage;
  rcsAccountMisPage: AccountMisPage;
  truecallerAccountMisPage: AccountMisPage;
  emailAccountMisPage: AccountMisPage;
  pushCampaignsPage: PushCampaignsPage;
  createPushCampaignPage: CreatePushCampaignPage;
  pushConfigurationsPage: PushConfigurationsPage;
  createPushIntegrationPage: CreatePushIntegrationPage;
  appPushSummaryPage: SummaryReportPage;
  passwordSettingsPage: PasswordSettingsPage;
};

export const test = base.extend<AppFixtures>({
  useAuthenticatedSession: [true, { option: true }],
  context: async ({ context, useAuthenticatedSession }, use) => {
    if (useAuthenticatedSession) {
      await restoreSessionStorage(context, panelSession);
    }

    await use(context);
  },
  // Calls the API with the token auth setup saved, e.g. api.get('/api/v1/settings').
  api: async ({ playwright }, use) => {
    const token = readAccessToken(panelSession);

    if (!token) {
      throw new Error('No saved access token. Run the auth-setup project first.');
    }

    const api = await playwright.request.newContext({
      baseURL: appConfig.apiUrl,
      extraHTTPHeaders: { Authorization: `Bearer ${token}` },
    });

    await use(api);
    await api.dispose();
  },
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  forgotPasswordPage: async ({ page }, use) => {
    await use(new ForgotPasswordPage(page));
  },
  logoutComponent: async ({ page }, use) => {
    await use(new LogoutComponent(page));
  },
  appHeader: async ({ page }, use) => {
    await use(new AppHeader(page));
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },
  sideNav: async ({ page }, use) => {
    await use(new SideNav(page));
  },
  smsCampaignsPage: async ({ page }, use) => {
    await use(new SmsCampaignsPage(page));
  },
  createSmsCampaignPage: async ({ page }, use) => {
    await use(new CreateSmsCampaignPage(page));
  },
  senderIdsPage: async ({ page }, use) => {
    await use(new SenderIdsPage(page));
  },
  createSenderIdPage: async ({ page }, use) => {
    await use(new CreateSenderIdPage(page));
  },
  templatesPage: async ({ page }, use) => {
    await use(new TemplatesPage(page));
  },
  createTemplatePage: async ({ page }, use) => {
    await use(new CreateTemplatePage(page));
  },
  whatsAppSummaryPage: async ({ page }, use) => {
    await use(new SummaryReportPage(page, whatsAppSummary));
  },
  smsSummaryPage: async ({ page }, use) => {
    await use(new SummaryReportPage(page, smsSummary));
  },
  whatsAppAdvancedPage: async ({ page }, use) => {
    await use(new AdvancedReportPage(page, whatsAppAdvanced));
  },
  smsAdvancedPage: async ({ page }, use) => {
    await use(new AdvancedReportPage(page, smsAdvanced));
  },
  rcsSummaryPage: async ({ page }, use) => {
    await use(new SummaryReportPage(page, rcsSummary));
  },
  rcsAdvancedPage: async ({ page }, use) => {
    await use(new AdvancedReportPage(page, rcsAdvanced));
  },
  truecallerSummaryPage: async ({ page }, use) => {
    await use(new SummaryReportPage(page, truecallerSummary));
  },
  truecallerAdvancedPage: async ({ page }, use) => {
    await use(new AdvancedReportPage(page, truecallerAdvanced));
  },
  emailSummaryPage: async ({ page }, use) => {
    await use(new SummaryReportPage(page, emailSummary));
  },
  emailAdvancedPage: async ({ page }, use) => {
    await use(new AdvancedReportPage(page, emailAdvanced));
  },
  smsAccountMisPage: async ({ page }, use) => {
    await use(new AccountMisPage(page, smsAccountMis));
  },
  whatsAppAccountMisPage: async ({ page }, use) => {
    await use(new AccountMisPage(page, whatsAppAccountMis));
  },
  rcsAccountMisPage: async ({ page }, use) => {
    await use(new AccountMisPage(page, rcsAccountMis));
  },
  truecallerAccountMisPage: async ({ page }, use) => {
    await use(new AccountMisPage(page, truecallerAccountMis));
  },
  emailAccountMisPage: async ({ page }, use) => {
    await use(new AccountMisPage(page, emailAccountMis));
  },
  pushCampaignsPage: async ({ page }, use) => {
    await use(new PushCampaignsPage(page));
  },
  createPushCampaignPage: async ({ page }, use) => {
    await use(new CreatePushCampaignPage(page));
  },
  pushConfigurationsPage: async ({ page }, use) => {
    await use(new PushConfigurationsPage(page));
  },
  createPushIntegrationPage: async ({ page }, use) => {
    await use(new CreatePushIntegrationPage(page));
  },
  appPushSummaryPage: async ({ page }, use) => {
    await use(new SummaryReportPage(page, appPushSummary));
  },
  passwordSettingsPage: async ({ page }, use) => {
    await use(new PasswordSettingsPage(page));
  },
});

export { expect } from '@playwright/test';
