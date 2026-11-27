# Postman

1. No Postman, importe `gym-management-api.postman_collection.json` e `gym-management-api.local.postman_environment.json`.
2. Selecione o environment **gym-management-api local**.
3. Preencha `adminEmail` e `adminPassword` no environment. Não salve esses valores no arquivo do repositório.
4. Rode as requisições na ordem: Login, Me, Me sem token, Refresh, Logout.

Os tokens são salvos automaticamente pelos scripts de teste de Login e Refresh.
