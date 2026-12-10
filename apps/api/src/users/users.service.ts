import { Injectable, NotFoundException } from '@nestjs/common';
import { Workbook } from 'exceljs';
import { ROLE_LABELS } from '@nir/shared';
import { PrismaService } from '../prisma/prisma.service';

const BRAND_GREEN = 'FF007A4E';
const DATE_FMT = 'yyyy-mm-dd hh:mm';
/** Excel dates have no time zone and ExcelJS writes the UTC fields, so shift to Bangladesh time (UTC+6, no DST). */
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
const bdTime = (d: Date | null | undefined) => (d ? new Date(d.getTime() + BD_OFFSET_MS) : null);

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findProfileById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        designation: true,
        institution: true,
        avatarUrl: true,
        evaluatorCategoryIds: true,
        preliminaryReviewerCategoryIds: true,
        authenticityReviewerCategoryIds: true,
        roles: true,
        locale: true,
        isActive: true,
        mfaEnabled: true,
        createdAt: true,
        innovatorProfile: {
          select: {
            irn: true,
            nidVerified: true,
            bio: true,
            organization: { select: { name: true } },
          },
        },
        investorProfile: { select: { id: true, organizationName: true, binVerified: true } },
        mentorProfile: { select: { id: true, bio: true } },
        ministryProfile: { select: { id: true, ministryId: true, title: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Restricted to Preliminary Reviewers / Expert Evaluators / admins — see users.controller.ts guard. */
  async findSubmitterProfile(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        avatarUrl: true,
        designation: true,
        institution: true,
        innovatorProfile: {
          select: {
            irn: true,
            nidVerified: true,
            bio: true,
            organization: { select: { name: true, type: true, websiteUrl: true } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('Submitter not found');
    return user;
  }

  /**
   * Admin "Download all users" workbook (.xlsx): one row per account, every field the admin can
   * see plus registration and last-login time. Secrets (passwordHash, mfaSecret) are never selected.
   */
  async exportAllUsersWorkbook(exportedBy: string) {
    const [users, categories] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          roles: true,
          isActive: true,
          rejectedAt: true,
          locale: true,
          designation: true,
          institution: true,
          emailVerifiedAt: true,
          phoneVerifiedAt: true,
          mfaEnabled: true,
          evaluatorCategoryIds: true,
          preliminaryReviewerCategoryIds: true,
          authenticityReviewerCategoryIds: true,
          createdAt: true,
          lastLoginAt: true,
          updatedAt: true,
          innovatorProfile: { select: { irn: true, organization: { select: { name: true } } } },
        },
      }),
      this.prisma.category.findMany({ select: { id: true, nameEn: true } }),
    ]);
    const catName = new Map(categories.map((c) => [c.id, c.nameEn]));
    const cats = (ids: string[]) => ids.map((id) => catName.get(id) ?? id).join(', ');
    // Same three states the admin UI uses: active, rejected, or inactive without a rejection
    // (awaiting approval, or deactivated by an admin — the schema can't tell those apart).
    const status = (u: { isActive: boolean; rejectedAt: Date | null }) =>
      u.isActive ? 'Active' : u.rejectedAt ? 'Rejected' : 'Pending / Deactivated';
    const yesNo = (v: unknown) => (v ? 'Yes' : 'No');

    const wb = new Workbook();
    wb.creator = 'National Innovation Repository (NIR)';
    wb.created = new Date();

    const ws = wb.addWorksheet('Users');
    ws.columns = [
      { header: 'SL', key: 'sl', width: 6 },
      { header: 'Full name', key: 'name', width: 28 },
      { header: 'Email', key: 'email', width: 32 },
      { header: 'Phone', key: 'phone', width: 18 },
      { header: 'Roles', key: 'roles', width: 40 },
      { header: 'Account status', key: 'status', width: 20 },
      { header: 'Language', key: 'language', width: 10 },
      { header: 'Designation', key: 'designation', width: 22 },
      { header: 'Institution', key: 'institution', width: 28 },
      { header: 'Innovator ID (IRN)', key: 'irn', width: 20 },
      { header: 'Organization', key: 'organization', width: 28 },
      { header: 'Email verified', key: 'emailVerified', width: 12 },
      { header: 'Phone verified', key: 'phoneVerified', width: 12 },
      { header: 'MFA enabled', key: 'mfa', width: 10 },
      { header: 'Evaluator categories', key: 'evalCats', width: 30 },
      { header: 'Preliminary reviewer categories', key: 'prelimCats', width: 30 },
      { header: 'Authenticity reviewer categories', key: 'authCats', width: 30 },
      { header: 'Registration date & time', key: 'registered', width: 20, style: { numFmt: DATE_FMT } },
      { header: 'Last login date & time', key: 'lastLogin', width: 20, style: { numFmt: DATE_FMT } },
      { header: 'Last updated', key: 'updated', width: 20, style: { numFmt: DATE_FMT } },
      { header: 'User ID', key: 'id', width: 28 },
    ];
    users.forEach((u, idx) => {
      ws.addRow({
        sl: idx + 1,
        name: u.fullName,
        email: u.email,
        // Text, not a number — keeps the leading +/0 of the mobile number.
        phone: u.phone ?? '',
        roles: u.roles.map((r) => ROLE_LABELS[r] ?? r).join(', '),
        status: status(u),
        language: u.locale,
        designation: u.designation ?? '',
        institution: u.institution ?? '',
        irn: u.innovatorProfile?.irn ?? '',
        organization: u.innovatorProfile?.organization?.name ?? '',
        emailVerified: yesNo(u.emailVerifiedAt),
        phoneVerified: yesNo(u.phoneVerifiedAt),
        mfa: yesNo(u.mfaEnabled),
        evalCats: cats(u.evaluatorCategoryIds),
        prelimCats: cats(u.preliminaryReviewerCategoryIds),
        authCats: cats(u.authenticityReviewerCategoryIds),
        registered: bdTime(u.createdAt),
        lastLogin: bdTime(u.lastLoginAt) ?? 'Never',
        updated: bdTime(u.updatedAt),
        id: u.id,
      });
    });
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_GREEN } };
    header.alignment = { vertical: 'middle', wrapText: true };
    header.height = 30;
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };

    const info = wb.addWorksheet('Export info');
    info.columns = [
      { header: 'Field', key: 'k', width: 30 },
      { header: 'Value', key: 'v', width: 48 },
    ];
    info.addRows([
      { k: 'Exported at', v: bdTime(new Date()) },
      { k: 'Exported by', v: exportedBy },
      { k: 'Total users', v: users.length },
      { k: 'Time zone', v: 'All dates and times are Bangladesh time (UTC+6)' },
    ]);
    info.getCell('B2').numFmt = DATE_FMT;
    info.getRow(1).font = { bold: true };

    const stamp = new Date(Date.now() + BD_OFFSET_MS).toISOString().slice(0, 10);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return { buffer, filename: `nir-users-${stamp}.xlsx`, userCount: users.length };
  }
}
