export const getNearbyTechs = async (req: Request, res: Response) => {
  try {
    // Buscamos apenas usuários que são TECNICO e possuem coordenadas
    const techs = await prisma.user.findMany({
      where: {
        role: 'TECNICO',
        latitude: { not: null },
        longitude: { not: null }
      },
      select: {
        id: true,
        name: true,
        latitude: true,
        longitude: true,
        photo: true
      }
    });

    return res.json(techs);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar técnicos próximos." });
  }
};