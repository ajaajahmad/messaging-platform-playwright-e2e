import type { APIRequestContext } from '@playwright/test';
import type { AdminUserDetails } from '../../../pages/admin/admin-group/admin-user-form.page';
import type { SmppSettings } from '../../../pages/admin/components/user-form.component';
import type { NewAdminUser } from '../../../pages/admin/users/create-user.page';
import { createRole, findRoles } from '../../../utils/admin-api';
import { appConfig } from '../../../utils/config';
import { monthsAhead } from '../../../utils/date-time';
import { generatePolicyPassword } from '../../../utils/password';
import { randomDigits, uniqueSuffix } from '../../../utils/random';

// The users the write specs create, all under the Compiled Test organization and named
// qa_auto_<timestamp>, so the update specs can tell them from everyone else's.
export function newUser(): NewAdminUser {
  const stamp = Date.now().toString();

  return {
    organization: 'Compiled Test',
    companyName: 'QA Automation',
    fullName: 'QA Automation User',
    username: `qa_auto_${stamp}`,
    email: `qa_auto_${stamp}@example.com`,
    mobile: `9${stamp.slice(-9)}`,
    dltEntityId: `1${stamp}${stamp.slice(-5)}`.slice(0, 19),
    currencyUnit: 'INR',
    amount: '1',
    timeZone: 'Asia/Kolkata',
    country: 'India',
    expiresInYear: new Date().getFullYear() + 1,
  };
}

// Named after the user's timestamp. The allowed IP is a documentation-only address (RFC 5737), so
// nothing real can bind with the account; a blank one would accept any IP. The session counts
// differ from the defaults (1 each) so a saved value can't pass by accident.
export function smppFor(user: NewAdminUser): SmppSettings {
  const stamp = user.username.slice(-13);

  return {
    username: `qa${stamp}`,
    shortcode: `5${stamp.slice(-7)}`,
    allowedIps: '192.0.2.10',
    maxTransmitterSessions: 3,
    maxReceiverSessions: 2,
    maxTransceiverSessions: 1,
  };
}

// Admin Users: each spec user holds this role of the specs' own, with no permissions, made the
// first time a run needs it. With Inactive status as well, the account can do nothing.
export const adminTestRole = 'QA Auto Admin User Role';

export async function ensureAdminTestRole(api: APIRequestContext): Promise<void> {
  if (!(await findRoles(api, adminTestRole)).some((role) => role.role === adminTestRole)) {
    await createRole(api, adminTestRole);
  }
}

// An admin user the specs may create: qa_auto_<stamp>@<official_email_domain>, Inactive, expiring
// next month. Admin users can't be deleted. The password meets the policy and is kept nowhere.
export function newAdminGroupUser(): AdminUserDetails {
  const username = `qa_auto_${uniqueSuffix().toLowerCase()}@${appConfig.officialEmailDomain}`;

  return {
    fullName: 'QA Automation Admin',
    username,
    password: generatePolicyPassword(username, ''),
    mobile: `9${randomDigits(9)}`,
    countries: ['India'],
    state: 'Delhi',
    city: 'New Delhi',
    zipcode: '110001',
    address: 'QA automation, not a real address',
    role: adminTestRole,
    expiresOn: monthsAhead(1),
    status: 'Inactive',
  };
}
