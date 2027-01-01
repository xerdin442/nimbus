import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { Dashboard } from '@src/common/decorators/auth.decorators';
import { ImageUpload } from '@src/common/decorators/image-upload.decorator';
import {
  CurrentMembership,
  CurrentTenant,
  CurrentUser,
} from '@src/common/decorators/request.decorators';
import { RequiresSubscription } from '@src/common/decorators/requires-subscription.decorator';
import { VerifiedOrgForLive } from '@src/common/decorators/verified-org.decorator';
import type {
  AuthenticatedUser,
  MembershipContext,
  TenantContext,
} from '@src/common/types';
import { ConcessionOrdersService } from '../../concession-orders.service';
import { ConcessionsService } from '../../concessions.service';
import {
  CounterSaleDto,
  CreateConcessionItemDto,
  ListConcessionItemsQueryDto,
  ListCounterSalesQueryDto,
  RefundCounterSaleDto,
  UpdateConcessionItemDto,
  UpdateStockDto,
} from '../../dto/concession.dto';

@Controller('dashboard/concessions')
export class DashboardConcessionsController {
  constructor(
    private readonly concessions: ConcessionsService,
    private readonly orders: ConcessionOrdersService,
  ) {}

  @Get('items')
  @Dashboard()
  listItems(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Query() query: ListConcessionItemsQueryDto,
  ) {
    return this.concessions.list(tenant, query.locationId, membership);
  }

  @Post('items')
  @Dashboard('owner', 'manager')
  createItem(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Body() dto: CreateConcessionItemDto,
  ) {
    return this.concessions.create(tenant, membership, dto);
  }

  @Patch('items/:id')
  @Dashboard('owner', 'manager')
  updateItem(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateConcessionItemDto,
  ) {
    return this.concessions.update(tenant, membership, id, dto);
  }

  @Patch('items/:id/stock')
  @Dashboard()
  updateStock(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStockDto,
  ) {
    return this.concessions.updateStock(tenant, membership, id, dto);
  }

  @Post('items/:id/image')
  @HttpCode(HttpStatus.OK)
  @Dashboard('owner', 'manager')
  @ImageUpload(5)
  uploadImage(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.concessions.uploadImage(tenant, membership, id, file);
  }

  @Delete('items/:id/image')
  @Dashboard('owner', 'manager')
  removeImage(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.concessions.removeImage(tenant, membership, id);
  }

  @Delete('items/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Dashboard('owner', 'manager')
  removeItem(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.concessions.remove(tenant, membership, id);
  }

  /** Snacks sold on their own. Those bought with tickets are on their reservation. */
  @Get('orders')
  @Dashboard()
  listOrders(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Query() query: ListCounterSalesQueryDto,
  ) {
    return this.orders.list(tenant, membership, query);
  }

  @Post('orders')
  @Dashboard()
  @VerifiedOrgForLive()
  @RequiresSubscription()
  sell(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CounterSaleDto,
  ) {
    return this.orders.sell(tenant, membership, user.id, dto);
  }

  @Get('orders/:id')
  @Dashboard()
  getOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orders.get(tenant, membership, id);
  }

  @Post('orders/:id/refund')
  @HttpCode(HttpStatus.OK)
  @Dashboard('owner', 'manager')
  refundOrder(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundCounterSaleDto,
  ) {
    return this.orders.refund(tenant, membership, user.id, id, dto.note);
  }

  /** For snacks on a reservation: a counter sale is handed over when it's made. */
  @Post('orders/:id/collect')
  @HttpCode(HttpStatus.OK)
  @Dashboard()
  collect(
    @CurrentTenant() tenant: TenantContext,
    @CurrentMembership() membership: MembershipContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orders.collect(tenant, membership, user.id, id);
  }
}
