import { Injectable, StreamableFile } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Workbook } from 'exceljs';
import { createReadStream, statSync } from 'fs';
import { basename, join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { ExportSubmissionsDto } from './dto/export-submissions.dto';

const BRAND_GREEN = 'FF007A4E';
const DATE_FMT = 'yyyy-mm-dd hh:mm';
const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
const bdTime = (value: Date | null | undefined) => (value ? new Date(value.getTime() + BD_OFFSET_MS) : null);

const human = (value: string | null | undefined) =>
  value ? value.split('_').map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(' ') : '';

const yesNo = (value: unknown) => (typeof value === 'boolean' ? (value ? 'Yes' : 'No') : '');

// Prevent spreadsheet formula injection while retaining text as a text cell.
export const sanitizeExportText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
};

const headers = [
  'Serial Number', 'Unique Innovation ID', 'Innovation Title', 'Summary', 'Category', 'Innovation Type',
  'Problem Statement', 'Proposed Solution', 'Objectives', 'Key Features', 'Target Beneficiaries', 'Impact',
  'Region', 'IP Status', 'Technology Readiness Level (TRL)', 'Recognition Needed', 'Mentorship Needed',
  'Funding Needed', 'Terms and Conditions Accepted', 'University / Academic Institution', 'University Type',
  'Innovator Name', 'Email Address', 'Mobile Number', 'Organization or Institution', 'Innovator Type',
  'Team Name', 'Team Member Names', 'Team Member Details',
  'Innovation Photographs', 'Supporting Documents', 'Research Papers', 'Prototype Documents',
  'Intellectual Property Documents', 'Video Links', 'Website or Demonstration Links', 'Other Uploaded Attachments',
  'Submission Date and Time', 'Last Updated Date and Time', 'Current Submission Status', 'Assigned Reviewer',
  'Evaluation Status', 'Evaluation Score', 'Evaluation Recommendation', 'Reviewer Remarks', 'Approval Status',
  'Publication Date',
  'Development Stage', 'Funding Source', 'Commercialization Status', 'Replication Potential',
  'Submission Channel', 'Challenge', 'Challenge Submission Details', 'Tags', 'SDG Tags',
  'Pipeline Stage', 'Latitude', 'Longitude', 'Language', 'Featured', 'Publication/Approval Letter',
];

@Injectable()
export class SubmissionExportService {
  constructor(private readonly prisma: PrismaService) {}

  private async buildRows(filters: ExportSubmissionsDto) {
    const query = filters.q?.trim();
    const matchingSubmitters = query
      ? await this.prisma.user.findMany({
          where: {
            OR: [
              { fullName: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
            ],
          },
          select: { id: true },
          take: 500,
        })
      : [];
    const where: Prisma.InnovationWhereInput = {
      ...(filters.status
        ? { reviewStatus: filters.status as any }
        : { reviewStatus: { not: 'DRAFT' } }),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.submissionChannel ? { submissionChannel: filters.submissionChannel } : {}),
      ...(filters.challengeId ? { challengeId: filters.challengeId } : {}),
      ...(filters.regionId ? { regionId: filters.regionId } : {}),
      ...(filters.ipStatus ? { ipStatus: filters.ipStatus as any } : {}),
      ...(filters.innovationType ? { innovationType: filters.innovationType as any } : {}),
      ...(filters.trl ? { technologyReadinessLevel: filters.trl } : {}),
      ...(typeof filters.recognitionNeeded === 'boolean' ? { recognitionNeeded: filters.recognitionNeeded } : {}),
      ...(typeof filters.mentorshipNeeded === 'boolean' ? { mentorshipNeeded: filters.mentorshipNeeded } : {}),
      ...(typeof filters.fundingNeeded === 'boolean' ? { fundingNeeded: filters.fundingNeeded } : {}),
      ...(query
        ? {
            OR: [
              { titleEn: { contains: query, mode: 'insensitive' } },
              { titleBn: { contains: query, mode: 'insensitive' } },
              { innovationCode: { contains: query, mode: 'insensitive' } },
              ...(matchingSubmitters.length ? [{ submittedById: { in: matchingSubmitters.map((user) => user.id) } }] : []),
            ],
          }
        : {}),
      ...(filters.fromDate || filters.toDate
        ? {
            submittedAt: {
              ...(filters.fromDate ? { gte: new Date(`${filters.fromDate}T00:00:00`) } : {}),
              ...(filters.toDate ? { lte: new Date(`${filters.toDate}T23:59:59.999`) } : {}),
            },
          }
        : {}),
    };

    const innovations = await this.prisma.innovation.findMany({
      where,
      include: {
        category: true,
        university: true,
        region: true,
        organization: true,
        team: {
          include: {
            innovator: { include: { user: { select: { fullName: true, email: true, phone: true, designation: true, institution: true } } } },
            user: { select: { fullName: true, email: true, phone: true, designation: true, institution: true } },
          },
        },
        attachments: true,
        tags: { include: { tag: true } },
        sdgTags: { include: { sdgTag: true } },
        challenge: { select: { titleEn: true, titleBn: true } },
        evaluations: {
          include: { evaluator: { select: { fullName: true, email: true } } },
          orderBy: { submittedAt: 'desc' },
        },
        panelAssignments: { include: { evaluator: { select: { fullName: true, email: true } } } },
        reviewComments: {
          include: { author: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
    });

    if (filters.evaluationStatus) {
      return innovations.filter((innovation) => {
        const submitted = innovation.evaluations.some((evaluation) => evaluation.submittedAt);
        const pending = innovation.panelAssignments.length > 0;
        const actual = submitted ? 'SUBMITTED' : pending ? 'PENDING' : 'NOT_EVALUATED';
        return actual === filters.evaluationStatus;
      });
    }
    return innovations;
  }

  private attachmentLink(attachment: { id: string; url: string }) {
    const publicApiUrl = process.env.NEXT_PUBLIC_API_URL || process.env.API_PUBLIC_URL;
    const route = `/api/v1/innovations/admin/attachments/${attachment.id}/download`;
    if (publicApiUrl) return `${publicApiUrl.replace(/\/$/, '')}${route}`;
    return `http://localhost:4000${route}`;
  }

  async getAttachmentDownload(attachmentId: string) {
    const attachment = await this.prisma.innovationAttachment.findUnique({ where: { id: attachmentId } });
    if (!attachment || !attachment.url.startsWith('/uploads/')) return null;
    const fileName = basename(attachment.url);
    const filePath = join(process.env.UPLOAD_DIR ?? './uploads', fileName);
    try {
      if (!statSync(filePath).isFile()) return null;
    } catch {
      return null;
    }
    return { attachment, filePath };
  }

  async export(filters: ExportSubmissionsDto, exportedBy: string) {
    const innovations = await this.buildRows(filters);
    const submitterIds = [...new Set(innovations.map((innovation) => innovation.submittedById))];
    const submitters = await this.prisma.user.findMany({
      where: { id: { in: submitterIds } },
      select: {
        id: true, fullName: true, email: true, phone: true, designation: true, institution: true,
        innovatorProfile: { select: { irn: true, organization: { select: { name: true, type: true } } } },
      },
    });
    const submitterById = new Map(submitters.map((submitter) => [submitter.id, submitter]));

    const rows = innovations.map((innovation, index) => {
      const submitter = submitterById.get(innovation.submittedById);
      const memberNames = innovation.team.map((member) => member.displayName).filter(Boolean);
      const memberDetails = innovation.team.map((member) =>
        `${member.displayName}${member.roleInTeam ? ` (${member.roleInTeam})` : ''}${member.innovator?.user?.email ? ` - ${member.innovator.user.email}` : member.user?.email ? ` - ${member.user.email}` : ''}`,
      );
      const photos: string[] = [];
      const documents: string[] = [];
      const publications: string[] = [];
      const prototypes: string[] = [];
      const patents: string[] = [];
      const videos: string[] = [];
      const other: string[] = [];
      for (const attachment of innovation.attachments) {
        const link = this.attachmentLink(attachment);
        if (attachment.kind === 'PHOTO') photos.push(link);
        else if (attachment.kind === 'VIDEO') videos.push(link);
        else if (attachment.kind === 'PUBLICATION') publications.push(link);
        else if (attachment.kind === 'PATENT') patents.push(link);
        else if (attachment.kind === 'DOCUMENT' && /prototype/i.test(`${attachment.caption ?? ''} ${attachment.url}`)) prototypes.push(link);
        else if (attachment.kind === 'DOCUMENT') documents.push(link);
        else other.push(link);
      }

      const submittedEvaluations = innovation.evaluations.filter((evaluation) => evaluation.submittedAt);
      const reviewerNames = [...new Set([
        ...innovation.panelAssignments.map((assignment) => assignment.evaluator.fullName),
        ...submittedEvaluations.map((evaluation) => evaluation.evaluator.fullName),
      ])];
      const scores = submittedEvaluations
        .filter((evaluation) => evaluation.totalScore !== null)
        .map((evaluation) => `${evaluation.evaluator.fullName}: ${evaluation.totalScore}`);
      const recommendations = [...new Set(submittedEvaluations.map((evaluation) => human(evaluation.recommendation)).filter(Boolean))];
      const remarks = [
        innovation.reviewRemarks,
        ...innovation.reviewComments.map((comment) => `${comment.author.fullName}: ${comment.note}`),
      ].filter(Boolean);
      const approvalParts = [
        innovation.recognitionNeeded ? `Recognition: ${innovation.recognitionApproved ? 'Approved' : 'Pending/Not Approved'}` : null,
        innovation.mentorshipNeeded ? `Mentorship: ${innovation.mentorApproved ? 'Approved' : 'Pending/Not Approved'}` : null,
        innovation.fundingNeeded ? `Funding: ${innovation.fundApproved ? 'Approved' : 'Pending/Not Approved'}` : null,
      ].filter(Boolean);

      const challengeDetails = innovation.challengeResponses
        ? JSON.stringify(innovation.challengeResponses)
        : '';

      const row: Record<string, unknown> = {
        'Serial Number': index + 1,
        'Unique Innovation ID': innovation.innovationCode,
        'Innovation Title': innovation.titleEn,
        'Summary': innovation.summaryEn,
        'Category': innovation.category.nameEn,
        'Innovation Type': human(innovation.innovationType),
        'Problem Statement': innovation.problemStatement,
        'Proposed Solution': innovation.proposedSolution,
        'Objectives': innovation.objectives ?? '',
        'Key Features': innovation.keyFeatures ?? '',
        'Target Beneficiaries': innovation.targetBeneficiaries ?? '',
        'Impact': innovation.impact ?? '',
        'Region': innovation.region?.nameEn ?? '',
        'University / Academic Institution': innovation.university?.nameEn ?? (innovation.universityNotApplicable ? 'Not Applicable / No University Affiliation' : ''),
        'University Type': innovation.university ? human(innovation.university.type) : '',
        'IP Status': human(innovation.ipStatus),
        'Technology Readiness Level (TRL)': innovation.technologyReadinessLevel ?? '',
        'Recognition Needed': yesNo(innovation.recognitionNeeded),
        'Mentorship Needed': yesNo(innovation.mentorshipNeeded),
        'Funding Needed': yesNo(innovation.fundingNeeded),
        'Terms and Conditions Accepted': '',
        'Innovator Name': submitter?.fullName ?? '',
        'Email Address': submitter?.email ?? '',
        'Mobile Number': submitter?.phone ?? '',
        'Organization or Institution': submitter?.innovatorProfile?.organization?.name ?? submitter?.institution ?? innovation.organization?.name ?? '',
        'Innovator Type': submitter?.innovatorProfile?.organization?.type ? human(submitter.innovatorProfile.organization.type) : (submitter?.innovatorProfile ? 'Registered Innovator' : ''),
        'Team Name': '',
        'Team Member Names': memberNames.join(', '),
        'Team Member Details': memberDetails.join('\n'),
        'Innovation Photographs': photos.join('\n'),
        'Supporting Documents': documents.join('\n'),
        'Research Papers': publications.join('\n'),
        'Prototype Documents': prototypes.join('\n'),
        'Intellectual Property Documents': patents.join('\n'),
        'Video Links': videos.join('\n'),
        'Website or Demonstration Links': innovation.organization?.websiteUrl ?? '',
        'Other Uploaded Attachments': other.join('\n'),
        'Submission Date and Time': bdTime(innovation.submittedAt),
        'Last Updated Date and Time': bdTime(innovation.updatedAt),
        'Current Submission Status': human(innovation.reviewStatus),
        'Assigned Reviewer': reviewerNames.join(', '),
        'Evaluation Status': submittedEvaluations.length ? 'Submitted' : innovation.panelAssignments.length ? 'Pending' : 'Not Evaluated',
        'Evaluation Score': scores.join('\n'),
        'Evaluation Recommendation': recommendations.join(', '),
        'Reviewer Remarks': remarks.join('\n'),
        'Approval Status': approvalParts.join('; ') || '',
        'Publication Date': bdTime(innovation.publishedAt),
        'Development Stage': human(innovation.developmentStage),
        'Funding Source': human(innovation.fundingSource),
        'Commercialization Status': innovation.commercializationStatus ?? '',
        'Replication Potential': innovation.replicationPotential ?? '',
        'Submission Channel': human(innovation.submissionChannel),
        'Challenge': innovation.challenge ? (innovation.challenge.titleEn ?? '') : '',
        'Challenge Submission Details': challengeDetails,
        'Tags': innovation.tags.map((tag) => tag.tag.nameEn).join(', '),
        'SDG Tags': innovation.sdgTags.map((tag) => tag.sdgTag.nameEn).join(', '),
        'Pipeline Stage': human(innovation.pipelineStage),
        'Latitude': innovation.latitude ?? '',
        'Longitude': innovation.longitude ?? '',
        'Language': human(innovation.languageOriginal),
        'Featured': yesNo(innovation.isFeatured),
        'Publication/Approval Letter': innovation.approvalLetterUrl ?? '',
      };
      return row;
    });

    const date = new Date(Date.now() + BD_OFFSET_MS).toISOString().slice(0, 10);
    const format = filters.format ?? 'xlsx';
    if (format === 'csv') {
      const escape = (value: unknown) => {
        const text = sanitizeExportText(value instanceof Date ? bdTime(value)?.toISOString().replace('T', ' ').slice(0, 16) : value);
        return `"${text.replace(/"/g, '""')}"`;
      };
      const csvRows = [
        headers.map(escape).join(','),
        ...rows.map((row) => headers.map((header) => escape(row[header])).join(',')),
      ].join('\r\n');
      return {
        buffer: Buffer.from(`\ufeff${csvRows}`, 'utf8'),
        filename: `NIR_Innovation_Submissions_${date}.csv`,
        submissionCount: rows.length,
      };
    }

    const workbook = new Workbook();
    workbook.creator = 'National Innovation Repository (NIR)';
    workbook.created = new Date();
    const sheet = workbook.addWorksheet('Innovation Submissions');
    sheet.columns = headers.map((header) => ({
      header,
      key: header,
      width: header.includes('Remarks') || header.includes('Details') || header.includes('Statement') || header.includes('Solution') || header.includes('Summary') ? 50 : 24,
    }));
    rows.forEach((row) => sheet.addRow(Object.fromEntries(headers.map((header) => [header, row[header] instanceof Date ? bdTime(row[header] as Date) : sanitizeExportText(row[header])]))));

    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_GREEN } };
    headerRow.alignment = { vertical: 'middle', wrapText: true };
    headerRow.height = 32;
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      row.alignment = { vertical: 'top', wrapText: true };
      row.height = 36;
    });
    sheet.getColumn('Mobile Number').numFmt = '@';
    sheet.getColumn('Submission Date and Time').numFmt = DATE_FMT;
    sheet.getColumn('Last Updated Date and Time').numFmt = DATE_FMT;
    sheet.getColumn('Publication Date').numFmt = DATE_FMT;

    const info = workbook.addWorksheet('Export info');
    info.columns = [
      { header: 'Field', key: 'field', width: 28 },
      { header: 'Value', key: 'value', width: 70 },
    ];
    info.addRows([
      { field: 'Exported at', value: bdTime(new Date()) },
      { field: 'Exported by', value: exportedBy },
      { field: 'Total submissions', value: rows.length },
      { field: 'Time zone', value: 'All dates and times are Bangladesh time (UTC+6)' },
    ]);
    info.getRow(1).font = { bold: true };
    info.getCell('B2').numFmt = DATE_FMT;

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return {
      buffer,
      filename: `NIR_Innovation_Submissions_${date}.xlsx`,
      submissionCount: rows.length,
    };
  }

  async getDownloadStream(attachmentId: string) {
    const found = await this.getAttachmentDownload(attachmentId);
    if (!found) return null;
    return new StreamableFile(createReadStream(found.filePath), {
      type: found.attachment.mimeType ?? 'application/octet-stream',
      disposition: `attachment; filename="${basename(found.filePath)}"`,
    });
  }
}
