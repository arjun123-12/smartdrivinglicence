import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import PrivacyPolicy from './pages/PrivacyPolicy';
import { getRouteMetadata } from './utils/routeMetadata';

/**
 * Render the single-source PrivacyPolicy component and its route metadata for static pre-rendering.
 */
export function renderPrivacyRoute(routePath) {
  const html = renderToString(
    <StaticRouter location={routePath}>
      <PrivacyPolicy />
    </StaticRouter>
  );

  return {
    html,
    meta: getRouteMetadata(routePath),
  };
}
