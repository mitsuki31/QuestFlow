declare module "project-config" {
  export interface ProjectConfig {
    readonly Project: ProjectSection;
    readonly Author: AuthorSection;
    readonly License: LicenseSection;
    readonly Repository: RepositorySection;
  }
}

declare type ProjectConfig = import("project-config").ProjectConfig;

declare interface ProjectSection {
  readonly name: string;
  readonly version: string;
  readonly url: string;
  readonly description: string;
}

declare interface AuthorSection {
  readonly name: string;
  readonly github: string;
}

declare interface LicenseSection {
  readonly identifier: string;
  readonly file: string;
}

declare interface RepositorySection {
  readonly owner: string;
  readonly name: string;
  readonly defaultBranch: string;
}
