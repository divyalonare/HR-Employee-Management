import React, { useId } from 'react';
import artwork from './assets/doodle-wallpaper.png';

export function DoodleWallpaper({ alignment = "xMidYMid slice" } = {}) {
    const id = useId();
    const ink = id + '-ink';
    const mask = id + '-wallpaper';

    return <svg className="doodle-wallpaper" viewBox="0 0 593 587" preserveAspectRatio={alignment}
        aria-hidden="true" focusable="false">
        <defs>
            <filter id={ink} colorInterpolationFilters="sRGB">
                <feColorMatrix type="saturate" values="0" />
                <feConvolveMatrix order="3" kernelMatrix="0 -.25 0 -.25 2 -.25 0 -.25 0"
                    edgeMode="duplicate" preserveAlpha="true" />
                <feComponentTransfer>
                    <feFuncR type="linear" slope="-3.2" intercept="2.96" />
                    <feFuncG type="linear" slope="-3.2" intercept="2.96" />
                    <feFuncB type="linear" slope="-3.2" intercept="2.96" />
                </feComponentTransfer>
            </filter>
            <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="593" height="587">
                <image href={artwork} width="593" height="587" filter={'url(#' + ink + ')'} />
            </mask>
        </defs>
        <rect width="593" height="587" fill="var(--wallpaper-ink)" mask={'url(#' + mask + ')'} />
    </svg>;
}
