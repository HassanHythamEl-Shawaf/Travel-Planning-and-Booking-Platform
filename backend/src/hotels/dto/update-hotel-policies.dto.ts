import {
  IsOptional,
  IsString,
  IsNumber,
  Min,
  Max,
  IsArray,
  IsInt,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CancellationTierDto {
  @IsInt()
  @Min(0)
  daysBeforeCheckIn: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage: number;
}

export class CancellationPolicyDto {
  @IsNumber()
  @Min(0)
  freeCancellationHours: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentageAfterDeadline: number;

  @IsString()
  description: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  cancellationTiers?: CancellationTierDto[];
}

export class UpdateHotelPoliciesDto {
  @IsOptional()
  @IsString()
  checkInTime?: string;

  @IsOptional()
  @IsString()
  checkOutTime?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CancellationPolicyDto)
  cancellationPolicy?: CancellationPolicyDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  houseRules?: string[];
}