import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

const OPTIONAL_BOOLEAN = (value: unknown) =>
  value === true || value === 'true' ? true : value === false || value === 'false' ? false : value;

export class ExportSubmissionsDto {
  @IsOptional() @IsIn(['DRAFT', 'UNDER_REVIEW', 'AUTHENTICITY_REVIEW', 'SHORTLISTED', 'SELECTED', 'APPROVED', 'REJECTED', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'])
  status?: string;

  @IsOptional() @IsString() categoryId?: string;
  @IsOptional() @IsIn(['GENERAL', 'CHALLENGE'])
  submissionChannel?: 'GENERAL' | 'CHALLENGE';
  @IsOptional() @IsString() challengeId?: string;
  @IsOptional() @IsString() regionId?: string;
  @IsOptional() @IsIn(['NONE', 'PATENTED', 'PATENT_PENDING', 'UNDER_PROCESSING'])
  ipStatus?: string;
  @IsOptional() @IsIn(['PRODUCT', 'PROCESS', 'SERVICE', 'DIGITAL_SOLUTION', 'TECHNOLOGY', 'POLICY_INNOVATION', 'RESEARCH_OUTPUT'])
  innovationType?: string;
  @IsOptional() @IsInt() @Min(1) @Max(9) @Transform(({ value }) => Number(value))
  trl?: number;
  @IsOptional() @IsIn(['NOT_EVALUATED', 'PENDING', 'SUBMITTED'])
  evaluationStatus?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) fromDate?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) toDate?: string;
  @IsOptional() @Transform(({ value }) => OPTIONAL_BOOLEAN(value)) @IsBoolean()
  recognitionNeeded?: boolean;
  @IsOptional() @Transform(({ value }) => OPTIONAL_BOOLEAN(value)) @IsBoolean()
  mentorshipNeeded?: boolean;
  @IsOptional() @Transform(({ value }) => OPTIONAL_BOOLEAN(value)) @IsBoolean()
  fundingNeeded?: boolean;
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsIn(['xlsx', 'csv'])
  format?: 'xlsx' | 'csv';
  @IsOptional() @IsIn(['all', 'filtered'])
  scope?: 'all' | 'filtered';
}
