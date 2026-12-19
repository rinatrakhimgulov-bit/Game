using UnityEngine;
namespace IskazhenieCampaign.Integration {
    public sealed class CampaignEnemySurface : MonoBehaviour {
        internal Material Owned;
        internal Texture2D OwnedColor;
        void OnDestroy() { if(Owned)Destroy(Owned); if(OwnedColor)Destroy(OwnedColor); }
    }
}
