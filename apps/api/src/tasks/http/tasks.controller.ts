import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../../auth/application/ports.js';
import { CurrentUser, JwtAuthGuard } from '../../auth/http/jwt-auth.guard.js';
import { ChangeTaskStatus } from '../application/change-task-status.js';
import { CreateTask } from '../application/create-task.js';
import { DeleteTask } from '../application/delete-task.js';
import { GetTask } from '../application/get-task.js';
import { ListTasks } from '../application/list-tasks.js';
import { UpdateTask } from '../application/update-task.js';
import {
  ChangeStatusDto,
  CreateTaskDto,
  ListTasksDto,
  toTaskResponse,
  UpdateTaskDto,
} from './task.dto.js';

/** Translates HTTP into use case calls; no business rule lives here. */
@ApiTags('tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly createTask: CreateTask,
    private readonly listTasks: ListTasks,
    private readonly getTask: GetTask,
    private readonly updateTask: UpdateTask,
    private readonly changeTaskStatus: ChangeTaskStatus,
    private readonly deleteTask: DeleteTask,
  ) {}

  @Post()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateTaskDto) {
    return toTaskResponse(await this.createTask.execute({ ...body, ownerId: user.id }));
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListTasksDto) {
    const page = await this.listTasks.execute({ ...query, ownerId: user.id });
    return { ...page, items: page.items.map(toTaskResponse) };
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return toTaskResponse(await this.getTask.execute({ id, ownerId: user.id }));
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { version, ...changes }: UpdateTaskDto,
  ) {
    return toTaskResponse(
      await this.updateTask.execute({
        ...changes,
        id,
        ownerId: user.id,
        expectedVersion: version,
      }),
    );
  }

  @Patch(':id/status')
  async changeStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { status, version }: ChangeStatusDto,
  ) {
    return toTaskResponse(
      await this.changeTaskStatus.execute({
        id,
        ownerId: user.id,
        status,
        expectedVersion: version,
      }),
    );
  }

  @Delete(':id')
  @HttpCode(204)
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.deleteTask.execute({ id, ownerId: user.id });
  }
}
