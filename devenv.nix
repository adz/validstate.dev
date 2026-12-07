{ pkgs, lib, config, inputs, ...  }:

{
  packages = [
    pkgs.git
  ];

  # .NET and dev env
  languages.dotnet = {
    enable = true;
    package = pkgs.dotnet-sdk_10;
    lsp.enable = false;
  };
}
