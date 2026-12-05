import path from "path";
import prisma from "../../config/prisma.js";
import {
  resolveVisibleBootcampIds,
  applyBootcampScopeToFilters,
} from "../../utils/scopeVisibility.js";

const formatResource = (r) => ({
  ...r,
  url: r.externalUrl || r.fileUrl || null,
});

const hasBootcampAccess = async (user, bootcampId, activeRole = null) => {
  const allowedBootcampIds = await resolveVisibleBootcampIds(user, {
    activeRole,
    db: prisma,
  });
  return allowedBootcampIds === null || allowedBootcampIds.includes(bootcampId);
};

const queryScopedResources = async (filters, req) => {
  const allowedBootcampIds = await resolveVisibleBootcampIds(req.user, {
    activeRole: req.headers?.["x-active-role"] || null,
    db: prisma,
  });
  const scoped = applyBootcampScopeToFilters(filters, allowedBootcampIds);
  if (scoped.empty) return [];

  const resources = await prisma.resource.findMany({
    where: scoped.where,
    include: {
      bootcamp: { select: { id: true, title: true } },
      session: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return resources.map(formatResource);
};

export const getResources = async (req, res) => {
  try {
    const filters = {};
    if (req.query?.bootcampId) filters.bootcampId = req.query.bootcampId;
    if (req.query?.sessionId) filters.sessionId = req.query.sessionId;
    const data = await queryScopedResources(filters, req);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getResourcesByBootcamp = async (req, res) => {
  try {
    const { bootcampId } = req.params;
    const data = await queryScopedResources({ bootcampId }, req);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getResourcesBySession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await prisma.session.findUnique({
      where: { id: sessionId },
      select: { id: true, bootcampId: true },
    });
    if (!session) {
      return res.status(404).json({ success: false, message: "Session not found" });
    }

    const allowed = await hasBootcampAccess(
      req.user,
      session.bootcampId,
      req.headers?.["x-active-role"] || null
    );
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Session belongs to an unassigned bootcamp",
      });
    }

    const resources = await prisma.resource.findMany({
      where: { sessionId },
      include: {
        bootcamp: { select: { id: true, title: true } },
        session: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({ success: true, data: resources.map(formatResource) });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const uploadResource = async (req, res) => {
  try {
    const sessionId = req.params?.sessionId || req.body?.sessionId || null;
    const { title, description, bootcampId } = req.body || {};
    const externalUrl = (req.body?.externalUrl || req.body?.url || "").trim() || null;

    let resolvedBootcampId = bootcampId || null;
    if (sessionId) {
      const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { bootcampId: true },
      });
      if (!session) {
        return res.status(404).json({ success: false, message: "Session not found" });
      }
      if (!resolvedBootcampId) {
        resolvedBootcampId = session.bootcampId;
      } else if (session.bootcampId !== resolvedBootcampId) {
        return res.status(400).json({
          success: false,
          message: "Selected session does not belong to the specified bootcamp",
        });
      }
    }

    if (!resolvedBootcampId) {
      return res.status(400).json({
        success: false,
        message: "bootcampId is required",
      });
    }

    const canUpload = await hasBootcampAccess(req.user, resolvedBootcampId, "INSTRUCTOR");
    if (!canUpload) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Insufficient scope or permissions",
      });
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({
        success: false,
        message: "Resource title is required",
      });
    }

    if (!req.file && !externalUrl) {
      return res.status(400).json({
        success: false,
        message: "Either a file or an external URL must be provided",
      });
    }

    const userId = req.user.id || req.user.userId || req.user._id;

    const resource = await prisma.resource.create({
      data: {
        title: String(title).trim(),
        description: description ? String(description).trim() || null : null,
        fileUrl: req.file ? req.file.path || req.file.filename : null,
        externalUrl,
        mimeType: req.file?.mimetype || null,
        bootcampId: resolvedBootcampId,
        sessionId,
        uploadedById: userId,
      },
      include: {
        bootcamp: { select: { id: true, title: true } },
        session: { select: { id: true, title: true } },
      },
    });

    res.status(201).json({ success: true, data: formatResource(resource) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const downloadResource = async (req, res) => {
  try {
    const { id } = req.params;
    const resource = await prisma.resource.findUnique({
      where: { id },
    });

    if (!resource) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }

    if (resource.bootcampId && req.user) {
      const canDownload = await hasBootcampAccess(
        req.user,
        resource.bootcampId,
        req.headers?.["x-active-role"] || null
      );
      if (!canDownload) {
        return res.status(403).json({
          success: false,
          message: "Access denied: Resource belongs to an unassigned bootcamp",
        });
      }
    }

    await prisma.resource.update({
      where: { id },
      data: { downloadCount: { increment: 1 } },
    });

    if (resource.externalUrl) {
      return res.redirect(resource.externalUrl);
    }

    if (resource.fileUrl) {
      return res.download(path.resolve(resource.fileUrl));
    }

    res.status(200).json({ success: true, data: formatResource(resource) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
