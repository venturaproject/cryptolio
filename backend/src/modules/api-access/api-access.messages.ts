export class ListApiClientsQuery {
  constructor(readonly ownerId: string) {}
}

export class ListAllApiClientsQuery {
  constructor(readonly includeOwners = true) {}
}

export class CreateApiClientCommand {
  constructor(
    readonly ownerId: string,
    readonly name: string,
    readonly scopes: string[],
  ) {}
}

export class RevokeApiClientCommand {
  constructor(
    readonly ownerId: string | null,
    readonly id: string,
  ) {}
}

export class IssueApiTokenCommand {
  constructor(
    readonly clientId: string,
    readonly clientSecret: string,
  ) {}
}

export class RefreshApiTokenCommand {
  constructor(readonly refreshToken: string) {}
}

export class RevokeApiTokenCommand {
  constructor(readonly clientId: string) {}
}
