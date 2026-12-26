# Planifie la sauvegarde automatique de SolarCalc sur un PC Windows, pour l'utilisateur courant.
#
#   Installer  : pwsh -ExecutionPolicy Bypass -File scripts\planifier-sauvegarde.ps1
#   Supprimer  : pwsh -ExecutionPolicy Bypass -File scripts\planifier-sauvegarde.ps1 -Supprimer
#
# La tâche passe toutes les heures quand la session est ouverte, mais ne fait qu'une sauvegarde
# par jour (--if-needed) : si le PC ou MySQL était éteint, elle est rattrapée à l'heure suivante.
param([switch]$Supprimer)

$ErrorActionPreference = 'Stop'
$nom = 'SolarCalc - Sauvegarde automatique'

if ($Supprimer) {
    Unregister-ScheduledTask -TaskName $nom -Confirm:$false
    Write-Output "Tache supprimee : $nom"
    return
}

$projet = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $projet 'artisan'))) { throw "Projet Laravel introuvable : $projet" }
$php = (Get-Command php.exe).Source

# conhost --headless : aucune fenetre ne s'affiche pendant la sauvegarde.
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" `
    -Argument "--headless `"$php`" `"$projet\artisan`" app:backup --if-needed" -WorkingDirectory $projet
$declencheur = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Hours 1)
$options = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 20)

Register-ScheduledTask -TaskName $nom -Action $action -Trigger $declencheur -Settings $options `
    -Description 'Sauvegarde quotidienne de la base et des fichiers SolarCalc' -Force | Out-Null
Write-Output "Tache planifiee : $nom ($projet)"
