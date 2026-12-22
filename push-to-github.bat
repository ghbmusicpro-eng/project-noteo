@echo off
cd /d "%~dp0"
set REPO=https://github.com/ghbmusicpro-eng/project-noteo.git
set TMP_CLONE=%TEMP%\noteo-push
rmdir /s /q "%TMP_CLONE%" 2>nul
git clone %REPO% "%TMP_CLONE%" || goto fail
robocopy "%~dp0." "%TMP_CLONE%" /E /XD node_modules release dist .git /XF *.zip /NFL /NDL /NJH /NJS
cd /d "%TMP_CLONE%"
git add -A
git commit -m "Hand tech (key-accurate solver, thumb under palm), video lessons EN/FR/ES, Vercel config"
git push || goto fail
echo.
echo OK - tout est sur GitHub.
pause
exit /b 0
:fail
echo.
echo ERREUR - copie le message ci-dessus.
pause
