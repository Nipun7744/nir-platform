import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Ip } from '@nestjs/common';
import { Role } from '@prisma/client';
import { InnovationsService } from './innovations.service';
import { CreateInnovationDto } from './dto/create-innovation.dto';
import { UpdateInnovationDto } from './dto/update-innovation.dto';
import { AddTeamMemberDto } from './dto/add-team-member.dto';
import { AddAttachmentDto } from './dto/add-attachment.dto';
import { ReplaceAttachmentDto } from './dto/replace-attachment.dto';
import { UpdateFeaturedDto } from './dto/update-featured.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateApprovalDto } from './dto/update-approval.dto';
import { RepositoryFilterDto } from './dto/repository-filter.dto';
import { ActivityLogFilterDto } from './dto/activity-log-filter.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { Public } from '../common/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { ExportSubmissionsDto } from './dto/export-submissions.dto';
import { SubmissionExportService } from './submission-export.service';
import { AuditLogService } from '../common/services/audit-log.service';
import { PrismaService } from '../prisma/prisma.service';

@Controller('innovations')
export class InnovationsController {
  constructor(
    private readonly innovationsService: InnovationsService,
    private readonly submissionExport: SubmissionExportService,
    private readonly auditLog: AuditLogService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  create(@Body() dto: CreateInnovationDto, @CurrentUser() user: AuthenticatedUser) {
    return this.innovationsService.create(dto, user.id, user.roles);
  }

  @Get('mine')
  findMine(@CurrentUser() user: AuthenticatedUser) {
    return this.innovationsService.findMine(user.id);
  }

  @Get('moderation-queue')
  @UseGuards(RolesGuard)
  @Roles(Role.INSTITUTIONAL_COORDINATOR, Role.PLATFORM_ADMIN)
  findAllForModeration(@Query('reviewStatus') reviewStatus?: any) {
    return this.innovationsService.findAllForModeration(reviewStatus);
  }

  @Get('preliminary-review-queue')
  @UseGuards(RolesGuard)
  @Roles(Role.PRELIMINARY_REVIEWER, Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  findPreliminaryReviewQueue(
    @Query('reviewStatus') reviewStatus: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.findPreliminaryReviewQueue(user, reviewStatus);
  }

  @Get('authenticity-review-queue')
  @UseGuards(RolesGuard)
  @Roles(Role.AUTHENTICITY_REVIEWER, Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  findAuthenticityReviewQueue(
    @Query('reviewStatus') reviewStatus: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.findAuthenticityReviewQueue(user, reviewStatus);
  }

  /** Admin Repository Management listing — Platform/System Admin only, see PROJECT_CONTEXT.md. */
  @Get('admin/repository')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  findForRepositoryManagement(@Query() filters: RepositoryFilterDto) {
    return this.innovationsService.findForRepositoryManagement(filters);
  }

  /** Repository-wide admin activity feed (all innovations) — Platform/System Admin only. */
  @Get('admin/activity-log')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  listActivityLogAll(@Query() filters: ActivityLogFilterDto) {
    return this.innovationsService.listActivityLog(filters);
  }

  /** Download every matching submitted innovation, with no pagination applied. */
  @Get('admin/submissions/export')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async exportSubmissions(
    @Query() filters: ExportSubmissionsDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const admin = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { fullName: true, email: true },
    });
    const file = await this.submissionExport.export(
      filters,
      `${admin.fullName} <${admin.email}>`,
    );
    await this.auditLog.record({
      actorId: user.id,
      action: 'INNOVATION_SUBMISSIONS_EXPORTED',
      entityType: 'Innovation',
      metadata: {
        submissions: file.submissionCount,
        format: filters.format ?? 'xlsx',
        scope: filters.scope ?? 'filtered',
        filters,
      },
      ipAddress: ip,
    });
    return new StreamableFile(file.buffer, {
      type: (filters.format ?? 'xlsx') === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${file.filename}"`,
      length: file.buffer.length,
    });
  }

  /** Authenticated, role-gated download for private supporting documents. */
  @Get('admin/attachments/:attachmentId/download')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  async downloadAttachment(@Param('attachmentId') attachmentId: string) {
    const file = await this.submissionExport.getDownloadStream(attachmentId);
    if (!file) throw new NotFoundException('Attachment not found');
    return file;
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(':idOrSlug')
  findOne(@Param('idOrSlug') idOrSlug: string, @CurrentUser() viewer?: AuthenticatedUser) {
    return this.innovationsService.findOneForViewer(idOrSlug, viewer);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateInnovationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.update(id, dto, user.id, user.roles);
  }

  /** Delete-draft (R-002) — DRAFT-only, owner or privileged role; see InnovationsService.remove. */
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.innovationsService.remove(id, user.id, user.roles);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.innovationsService.submit(id, user.id, user.roles);
  }

  /** Admin "Submit & publish" — own DRAFT straight to PUBLISHED; see InnovationsService.publishDirect. */
  @Post(':id/publish')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  publishDirect(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.innovationsService.publishDirect(id, user.id);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles(Role.INSTITUTIONAL_COORDINATOR, Role.INNOVATION_MANAGER, Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN, Role.PRELIMINARY_REVIEWER, Role.AUTHENTICITY_REVIEWER)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.updateStatus(id, dto, user.id, user.roles);
  }

  /** Mark/unmark as featured (homepage + repository) — Platform/System Admin only. */
  @Patch(':id/featured')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  updateFeatured(
    @Param('id') id: string,
    @Body() dto: UpdateFeaturedDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.updateFeatured(id, dto, user.id);
  }

  @Patch(':id/approval')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  updateApproval(
    @Param('id') id: string,
    @Body() dto: UpdateApprovalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.updateApproval(id, dto, user.id);
  }

  /** Per-innovation admin activity history — Platform/System Admin only. */
  @Get(':id/activity-log')
  @UseGuards(RolesGuard)
  @Roles(Role.PLATFORM_ADMIN, Role.SYSTEM_ADMIN)
  listActivityLog(@Param('id') id: string, @Query() filters: ActivityLogFilterDto) {
    return this.innovationsService.listActivityLog({ ...filters, entityId: id });
  }

  @Get(':id/review-comments')
  @UseGuards(RolesGuard)
  @Roles(
    Role.PRELIMINARY_REVIEWER,
    Role.AUTHENTICITY_REVIEWER,
    Role.EXPERT_EVALUATOR,
    Role.INSTITUTIONAL_COORDINATOR,
    Role.INNOVATION_MANAGER,
    Role.PLATFORM_ADMIN,
    Role.SYSTEM_ADMIN,
  )
  listReviewComments(@Param('id') id: string) {
    return this.innovationsService.listReviewComments(id);
  }

  @Post(':id/team')
  addTeamMember(
    @Param('id') id: string,
    @Body() dto: AddTeamMemberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.addTeamMember(id, dto, user.id, user.roles);
  }

  @Delete(':id/team/:memberId')
  removeTeamMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.removeTeamMember(id, memberId, user.id, user.roles);
  }

  @Post(':id/attachments')
  addAttachment(
    @Param('id') id: string,
    @Body() dto: AddAttachmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.addAttachment(id, dto, user.id, user.roles);
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.removeAttachment(id, attachmentId, user.id, user.roles);
  }

  @Patch(':id/attachments/:attachmentId')
  replaceAttachment(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Body() dto: ReplaceAttachmentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.innovationsService.replaceAttachment(id, attachmentId, dto, user.id, user.roles);
  }
}
