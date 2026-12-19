using UnityEngine;

namespace IskazhenieCampaign.Integration {
    // Owns only the two runtime objects created for one Colossus arena instance.
    public sealed class ColossusSurfaceLifetime : MonoBehaviour {
        internal Material Owned;
        internal Texture2D OwnedColor;

        void OnDestroy() {
            if(Owned) Destroy(Owned);
            if(OwnedColor) Destroy(OwnedColor);
        }
    }
}
