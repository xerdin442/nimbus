import { Injectable } from '@nestjs/common';
import { CloudinaryService } from '@src/common/uploads/cloudinary.service';
import type {
  OrgSettingsInternal,
  OrgSettingsView,
  TenantContext,
} from '@src/common/types';
import { UpdateBrandingDto } from './dto/branding.dto';
import { OrgSettingsService } from './org-settings.service';

type BrandingAsset = 'logo' | 'header';

@Injectable()
export class BrandingService {
  constructor(
    private readonly settings: OrgSettingsService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async updateSocials(
    ctx: TenantContext,
    dto: UpdateBrandingDto,
  ): Promise<OrgSettingsView> {
    const values = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    ) as Partial<OrgSettingsInternal>;
    return this.settings.updateBranding(ctx, values);
  }

  async upload(
    ctx: TenantContext,
    file: Express.Multer.File | undefined,
    asset: BrandingAsset,
  ): Promise<OrgSettingsView> {
    const current = await this.settings.getInternal(ctx);
    const uploaded = await this.cloudinary.storeImage(file, {
      folder: `nimbus/orgs/${ctx.orgId}/branding`,
      name: asset,
    });

    let view: OrgSettingsView;
    try {
      view = await this.settings.updateBranding(
        ctx,
        asset === 'logo'
          ? {
              companyLogo: uploaded.url,
              companyLogoPublicId: uploaded.publicId,
            }
          : {
              emailHeaderImage: uploaded.url,
              emailHeaderImagePublicId: uploaded.publicId,
            },
      );
    } catch (error) {
      await this.cloudinary.discardImage(uploaded.publicId);
      throw error;
    }

    await this.cloudinary.discardImage(this.publicIdOf(current, asset));
    return view;
  }

  async remove(
    ctx: TenantContext,
    asset: BrandingAsset,
  ): Promise<OrgSettingsView> {
    const current = await this.settings.getInternal(ctx);
    const view = await this.settings.updateBranding(
      ctx,
      asset === 'logo'
        ? { companyLogo: null, companyLogoPublicId: null }
        : { emailHeaderImage: null, emailHeaderImagePublicId: null },
    );
    await this.cloudinary.discardImage(this.publicIdOf(current, asset));
    return view;
  }

  private publicIdOf(
    settings: OrgSettingsInternal,
    asset: BrandingAsset,
  ): string | null {
    return asset === 'logo'
      ? settings.companyLogoPublicId
      : settings.emailHeaderImagePublicId;
  }
}
