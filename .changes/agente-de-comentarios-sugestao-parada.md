---
impacto: capacidade_nova
secao: adicionado
titulo: Aviso na Central quando a sugestão do agente de comentários espera aprovação há mais de 24 horas
---

Com o agente de comentários em "Só sugerir", uma vez por dia o CRM confere se há sugestão esperando aprovação há mais de 24 horas. Havendo, a Central ganha um aviso por agente, para gerente e administrador, dizendo quantas sugestões estão paradas e onde aprovar (Comentários › Para aprovar). O aviso se fecha sozinho quando a fila esvazia; se alguém o fechar antes, ele volta no dia seguinte. Organização suspensa não recebe o aviso. A atualização agenda uma rotina nova no serviço de agendamento (`sugestao-parada`), que entra sozinha com a imagem nova; sem migration.
