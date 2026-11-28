# Reglas de Git y Commits

Instrucciones obligatorias para cualquier agente o asistente que haga commits en este repositorio:

- Escribe todos los mensajes de commit en español, claros y concisos.
- NUNCA incluyas `Co-Authored-By:` ni `Claude-Session:` en los mensajes de commit.
- Antes de ejecutar `git push`, revisa el último commit con `git log -1`. Si el entorno inyectó automáticamente los trailers `Co-Authored-By` o `Claude-Session`, límpialos inmediatamente usando `git commit --amend` antes de subir los cambios.
