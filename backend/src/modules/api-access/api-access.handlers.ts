import { CommandHandler, IQueryHandler, ICommandHandler, QueryHandler } from '@nestjs/cqrs';
import {
  CreateApiClientCommand,
  IssueApiTokenCommand,
  ListApiClientsQuery,
  ListAllApiClientsQuery,
  RefreshApiTokenCommand,
  RevokeApiClientCommand,
  RevokeApiTokenCommand,
} from './api-access.messages';
import { ApiAccessService } from './api-access.service';

@QueryHandler(ListApiClientsQuery)
export class ListApiClientsHandler implements IQueryHandler<ListApiClientsQuery> {
  constructor(private readonly service: ApiAccessService) {}
  execute(query: ListApiClientsQuery) {
    return this.service.list(query.ownerId);
  }
}

@QueryHandler(ListAllApiClientsQuery)
export class ListAllApiClientsHandler implements IQueryHandler<ListAllApiClientsQuery> {
  constructor(private readonly service: ApiAccessService) {}
  execute() {
    return this.service.listAll();
  }
}

@CommandHandler(CreateApiClientCommand)
export class CreateApiClientHandler implements ICommandHandler<CreateApiClientCommand> {
  constructor(private readonly service: ApiAccessService) {}
  execute(command: CreateApiClientCommand) {
    return this.service.create(command.ownerId, command.name, command.scopes);
  }
}

@CommandHandler(RevokeApiClientCommand)
export class RevokeApiClientHandler implements ICommandHandler<RevokeApiClientCommand> {
  constructor(private readonly service: ApiAccessService) {}
  execute(command: RevokeApiClientCommand) {
    return this.service.revoke(command.ownerId, command.id);
  }
}

@CommandHandler(IssueApiTokenCommand)
export class IssueApiTokenHandler implements ICommandHandler<IssueApiTokenCommand> {
  constructor(private readonly service: ApiAccessService) {}
  execute(command: IssueApiTokenCommand) {
    return this.service.issue(command.clientId, command.clientSecret);
  }
}

@CommandHandler(RefreshApiTokenCommand)
export class RefreshApiTokenHandler implements ICommandHandler<RefreshApiTokenCommand> {
  constructor(private readonly service: ApiAccessService) {}
  execute(command: RefreshApiTokenCommand) {
    return this.service.refresh(command.refreshToken);
  }
}

@CommandHandler(RevokeApiTokenCommand)
export class RevokeApiTokenHandler implements ICommandHandler<RevokeApiTokenCommand> {
  constructor(private readonly service: ApiAccessService) {}
  execute(command: RevokeApiTokenCommand) {
    return this.service.revokeToken(command.clientId);
  }
}
