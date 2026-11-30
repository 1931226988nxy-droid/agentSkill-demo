$ErrorActionPreference = 'Stop'

& node (Join-Path $PSScriptRoot 'install-skill.mjs')
exit $LASTEXITCODE
