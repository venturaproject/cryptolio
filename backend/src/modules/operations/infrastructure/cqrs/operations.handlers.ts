import { IQueryHandler, QueryHandler, CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import {
  CreateOperationCommand,
  CreateOperationTypeCommand,
  DeleteOperationCommand,
  GetAssetPreferencesQuery,
  ListOperationTypesQuery,
  ListOperationsQuery,
  SaveAssetPreferencesCommand,
  UpdateOperationCommand,
  UpdateOperationTypeCommand,
} from '../../application/operations.messages';
import { OperationsUseCases } from '../../application/operations.use-cases';

@QueryHandler(ListOperationsQuery)
export class ListOperationsHandler implements IQueryHandler<ListOperationsQuery> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(query: ListOperationsQuery) {
    return this.useCases.list(query.actor);
  }
}

@QueryHandler(ListOperationTypesQuery)
export class ListOperationTypesHandler implements IQueryHandler<ListOperationTypesQuery> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(query: ListOperationTypesQuery) {
    return this.useCases.listTypes(query.actor);
  }
}

@QueryHandler(GetAssetPreferencesQuery)
export class GetAssetPreferencesHandler implements IQueryHandler<GetAssetPreferencesQuery> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(query: GetAssetPreferencesQuery) {
    return this.useCases.getAssetPreferences(query.actor);
  }
}

@CommandHandler(SaveAssetPreferencesCommand)
export class SaveAssetPreferencesHandler implements ICommandHandler<SaveAssetPreferencesCommand> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(command: SaveAssetPreferencesCommand) {
    return this.useCases.saveAssetPreferences(command.actor, command.settings);
  }
}

@CommandHandler(CreateOperationTypeCommand)
export class CreateOperationTypeHandler implements ICommandHandler<CreateOperationTypeCommand> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(command: CreateOperationTypeCommand) {
    return this.useCases.createType(command.actor, command.input);
  }
}

@CommandHandler(UpdateOperationTypeCommand)
export class UpdateOperationTypeHandler implements ICommandHandler<UpdateOperationTypeCommand> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(command: UpdateOperationTypeCommand) {
    return this.useCases.updateType(command.actor, command.code, command.input);
  }
}

@CommandHandler(CreateOperationCommand)
export class CreateOperationHandler implements ICommandHandler<CreateOperationCommand> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(command: CreateOperationCommand) {
    return this.useCases.create(command.actor, command.input);
  }
}

@CommandHandler(UpdateOperationCommand)
export class UpdateOperationHandler implements ICommandHandler<UpdateOperationCommand> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(command: UpdateOperationCommand) {
    return this.useCases.update(command.actor, command.id, command.input);
  }
}

@CommandHandler(DeleteOperationCommand)
export class DeleteOperationHandler implements ICommandHandler<DeleteOperationCommand> {
  constructor(private readonly useCases: OperationsUseCases) {}
  execute(command: DeleteOperationCommand) {
    return this.useCases.delete(command.actor, command.id);
  }
}
