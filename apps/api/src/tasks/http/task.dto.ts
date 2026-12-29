import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH, type TaskProps } from '../domain/task.js';
import { TASK_STATUSES, type TaskStatus } from '../domain/task-status.js';

/** Unlike `IsOptional`, rejects an explicit `null`. */
const IfSent = () => ValidateIf((_object, value) => value !== undefined);

export class CreateTaskDto {
  @ApiProperty({ example: 'Prepare the demo', maxLength: TITLE_MAX_LENGTH })
  @IsString()
  @IsNotEmpty()
  @MaxLength(TITLE_MAX_LENGTH)
  title!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX_LENGTH)
  description?: string | null;
}

class VersionedDto {
  @ApiPropertyOptional({
    description: 'Version you are editing. If it is stale the request fails with 409.',
  })
  @IfSent()
  @IsInt()
  @Min(1)
  version?: number;
}

export class UpdateTaskDto extends VersionedDto {
  @ApiPropertyOptional({ maxLength: TITLE_MAX_LENGTH })
  @IfSent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TITLE_MAX_LENGTH)
  title?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(DESCRIPTION_MAX_LENGTH)
  description?: string | null;
}

export class ChangeStatusDto extends VersionedDto {
  @ApiProperty({ enum: TASK_STATUSES })
  @IsIn(TASK_STATUSES)
  status!: TaskStatus;
}

export class ListTasksDto {
  @ApiPropertyOptional({ enum: TASK_STATUSES })
  @IfSent()
  @IsIn(TASK_STATUSES)
  status?: TaskStatus;

  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;
}

/** What the client sees: the owner is implicit in the token. */
export function toTaskResponse({ ownerId: _ownerId, ...task }: TaskProps) {
  return task;
}
