import { SetMetadata } from '@nestjs/common';

export const SUPER_ADMIN_KEY = 'super_admin';

/** For platform routes. Other admins get a 403. */
export const SuperAdminOnly = () => SetMetadata(SUPER_ADMIN_KEY, true);
