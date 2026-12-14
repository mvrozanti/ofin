{
  description = "ofin-ask: the desktop end of ofin's Pergunte, the Claude CLI behind bubblewrap";

  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      pkgs = nixpkgs.legacyPackages.x86_64-linux;
    in
    {
      packages.x86_64-linux.default = pkgs.writeShellApplication {
        name = "ofin-ask";
        runtimeInputs = [
          pkgs.python3
          pkgs.bubblewrap
        ];
        text = "exec python3 ${./ofin_ask.py} \"$@\"";
      };
    };
}
