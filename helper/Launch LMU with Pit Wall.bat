@echo off
rem Starts the Pit Wall helper hidden, then the game.
rem Used from Steam: Le Mans Ultimate > Properties > Launch options:
rem   "<full path to this file>\Launch LMU with Pit Wall.bat" %command%
rem   e.g. "C:\Pit Wall\helper\Launch LMU with Pit Wall.bat" %command%
start "" wscript.exe //nologo "%~dp0start-helper-hidden.vbs"
start "" %*
