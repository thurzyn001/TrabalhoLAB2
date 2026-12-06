const authService = require('../services/auth.service');
const { tratarErroController } = require('./espaco.controller');

/**
 * POST /api/auth/login
 * Autentica usuário (USUARIO ou ADMIN) com e-mail e senha.
 */
async function login(req, res) {
  try {
    const resultado = await authService.autenticarUsuario(req.body);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'realizar login');
  }
}

/**
 * POST /api/auth/registro
 * Registra nova conta de estudante/profissional (papel USUARIO).
 */
async function registrar(req, res) {
  try {
    const resultado = await authService.registrarUsuario(req.body);
    return res.status(201).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'registrar nova conta');
  }
}

/**
 * GET /api/auth/me
 * Retorna o perfil do usuário autenticado pelo token Bearer.
 */
async function obterPerfil(req, res) {
  try {
    const resultado = await authService.obterPerfilAutenticado(req.usuario?.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'consultar perfil autenticado');
  }
}

/**
 * GET /api/auth/usuarios
 * Lista usuários cadastrados na plataforma (exclusivo para ADMIN).
 */
async function listarUsuarios(req, res) {
  try {
    const usuarios = await authService.listarUsuarios();
    return res.status(200).json(usuarios);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar usuários cadastrados');
  }
}

module.exports = {
  login,
  registrar,
  obterPerfil,
  listarUsuarios,
};
