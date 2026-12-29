import { Module } from '@nestjs/common';
import type { Kysely } from 'kysely';
import { AuthModule } from '../auth/auth.module.js';
import type { Clock, IdGenerator } from '../shared/application/ports.js';
import type { Database } from '../shared/infrastructure/database/database.js';
import { CLOCK, DATABASE, ID_GENERATOR } from '../shared/tokens.js';
import { ChangeTaskStatus } from './application/change-task-status.js';
import { CreateTask } from './application/create-task.js';
import { DeleteTask } from './application/delete-task.js';
import { GetTask } from './application/get-task.js';
import { ListTasks } from './application/list-tasks.js';
import type { TaskReader } from './application/ports/task.repository.js';
import type { TaskUnitOfWork } from './application/ports/task.unit-of-work.js';
import { UpdateTask } from './application/update-task.js';
import { TasksController } from './http/tasks.controller.js';
import { KyselyTaskRepository } from './infrastructure/kysely-task.repository.js';
import { KyselyTaskUnitOfWork } from './infrastructure/kysely-task.unit-of-work.js';
import { TASK_READER, TASK_UNIT_OF_WORK } from './tokens.js';

/**
 * Composition of the feature: this is the only file that knows which concrete
 * class implements each port. The use cases are plain classes.
 */
@Module({
  imports: [AuthModule],
  controllers: [TasksController],
  providers: [
    {
      provide: TASK_READER,
      useFactory: (db: Kysely<Database>) => new KyselyTaskRepository(db),
      inject: [DATABASE],
    },
    {
      provide: TASK_UNIT_OF_WORK,
      useFactory: (db: Kysely<Database>) => new KyselyTaskUnitOfWork(db),
      inject: [DATABASE],
    },
    {
      provide: CreateTask,
      useFactory: (unitOfWork: TaskUnitOfWork, ids: IdGenerator, clock: Clock) =>
        new CreateTask(unitOfWork, ids, clock),
      inject: [TASK_UNIT_OF_WORK, ID_GENERATOR, CLOCK],
    },
    {
      provide: ListTasks,
      useFactory: (tasks: TaskReader) => new ListTasks(tasks),
      inject: [TASK_READER],
    },
    {
      provide: GetTask,
      useFactory: (tasks: TaskReader) => new GetTask(tasks),
      inject: [TASK_READER],
    },
    {
      provide: UpdateTask,
      useFactory: (unitOfWork: TaskUnitOfWork, clock: Clock) =>
        new UpdateTask(unitOfWork, clock),
      inject: [TASK_UNIT_OF_WORK, CLOCK],
    },
    {
      provide: ChangeTaskStatus,
      useFactory: (unitOfWork: TaskUnitOfWork, clock: Clock) =>
        new ChangeTaskStatus(unitOfWork, clock),
      inject: [TASK_UNIT_OF_WORK, CLOCK],
    },
    {
      provide: DeleteTask,
      useFactory: (unitOfWork: TaskUnitOfWork, clock: Clock) =>
        new DeleteTask(unitOfWork, clock),
      inject: [TASK_UNIT_OF_WORK, CLOCK],
    },
  ],
})
export class TasksModule {}
